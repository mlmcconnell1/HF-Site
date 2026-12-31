import { openingHeading, renderEditorialMarkdown } from './markdown.ts';
import { parse } from 'yaml';

export type BackingNoteRecord = {
  finding: string;
  note_id: string;
  revision: number;
  path: string;
  sha256: string;
  investigations: string[];
  assets?: string[];
  investigation_records: Array<Record<string, unknown>>;
};

export type VerifiedPackageFiles = Map<string, Uint8Array>;

const notePathPattern = /^backing-notes\/([a-z0-9]+(?:-[a-z0-9]+)*)\/r([1-9][0-9]*)\.md$/;
const assetPathPattern = /^backing-notes\/([a-z0-9]+(?:-[a-z0-9]+)*)\/assets\/([A-Za-z0-9][A-Za-z0-9._-]*)$/;
const allowedAssetExtensions = new Set(['.csv', '.svg', '.png', '.jpg', '.jpeg', '.webp']);

type PinnedInvestigation = {
  kind?: 'pinned';
  id: string; revision: number; method: string; software: Record<string, string>;
  replay_inputs: Array<{ reference: string; sha256: string }>;
  results: Array<Record<string, unknown>>; evidence: Array<{ path: string; sha256: string; permission: string }>;
};
type PreliminaryInvestigation = { kind: 'preliminary'; id: string; revision: number; method: string };
export type Investigation = PinnedInvestigation | PreliminaryInvestigation;

function parseNote(bytes: Uint8Array, note: BackingNoteRecord): { body: string; metadata: Record<string, unknown> } {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!match) throw new Error(`Backing note ${note.note_id} has invalid frontmatter.`);
  let metadata: unknown;
  try { metadata = parse(match[1]!); } catch { throw new Error(`Backing note ${note.note_id} has invalid YAML frontmatter.`); }
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata) ||
      (metadata as Record<string, unknown>).schema !== 'hhp-backing-notes/v1' ||
      (metadata as Record<string, unknown>).finding !== note.note_id ||
      (metadata as Record<string, unknown>).revision !== note.revision ||
      JSON.stringify((metadata as Record<string, unknown>).investigations ?? []) !== JSON.stringify(note.investigations)) {
    throw new Error(`Backing note ${note.note_id} metadata does not match its verified identity.`);
  }
  return { body: match[2]!, metadata: metadata as Record<string, unknown> };
}

function noteTitle(metadata: Record<string, unknown>, heading: string, note: BackingNoteRecord): string {
  const question = typeof metadata.question === 'string' ? metadata.question.trim() : '';
  return question || heading || String(note.investigation_records[0]?.method || 'Investigation note');
}

export function backingNoteTitle(note: BackingNoteRecord, verifiedFiles: VerifiedPackageFiles): string {
  if (!note.path || !notePathPattern.test(note.path)) throw new Error(`Backing note path is invalid for ${note.note_id}.`);
  const bytes = verifiedFiles.get(note.path);
  if (!bytes) throw new Error(`Verified backing note file is missing: ${note.path}`);
  const { body, metadata } = parseNote(bytes, note);
  return noteTitle(metadata, openingHeading(body), note);
}

export async function renderBackingNote(slug: string, note: BackingNoteRecord, verifiedFiles: VerifiedPackageFiles, identitySuffix = '0') {
  if (!note.finding || !notePathPattern.test(note.path) || !Number.isSafeInteger(note.revision) || note.revision < 1) {
    throw new Error(`Backing note identity is invalid for finding ${slug}.`);
  }
  const noteBytes = verifiedFiles.get(note.path);
  if (!noteBytes) throw new Error(`Verified backing note file is missing: ${note.path}`);
  const attachments = new Map<string, string>();
  for (const path of note.assets ?? []) {
    const match = assetPathPattern.exec(path);
    if (!match || match[1] !== note.note_id || !allowedAssetExtensions.has(path.slice(path.lastIndexOf('.')).toLowerCase()) || !verifiedFiles.has(path)) {
      throw new Error(`Backing note attachment is not a verified safe asset: ${path}`);
    }
    if (attachments.has(match[2]!)) throw new Error(`Backing note attachment name is duplicated: ${match[2]}`);
    attachments.set(match[2]!, `/findings/${slug}/backing-notes/${note.note_id}/assets/${encodeURIComponent(match[2]!)}`);
  }
  const rawInvestigations = note.investigation_records as unknown as Investigation[];
  const investigations = rawInvestigations.map((item) => {
    const expected = `${item.id}@${item.revision}`;
    if (!note.investigations.includes(expected) || !item.id || !Number.isSafeInteger(item.revision)) {
      throw new Error(`Backing note ${note.note_id} contains an unpinned investigation record.`);
    }
    if (item.kind !== 'preliminary' && (!item.software || !Array.isArray(item.replay_inputs) || !Array.isArray(item.results) || !Array.isArray(item.evidence))) {
      throw new Error(`Backing note ${note.note_id} contains an incomplete pinned investigation record.`);
    }
    return item;
  });
  if (investigations.length !== note.investigations.length) throw new Error(`Backing note ${note.note_id} investigation inventory is incomplete.`);
  const parsed = parseNote(noteBytes, note);
  const body = parsed.body;
  const heading = openingHeading(body);
  const title = noteTitle(parsed.metadata, heading, note);
  const rendered = await renderEditorialMarkdown(body, {
    noteHeading: heading === title ? 'authored' : 'separate',
    slug: `${slug}/${note.note_id}`,
    headingIdPrefix: `${note.note_id}-${note.revision}-${identitySuffix}-`,
    internalTargetExists: (href) => {
      if (href.startsWith('#')) return /^#[a-z0-9-]+$/.test(href);
      if ([...attachments.values()].includes(href)) return true;
      const match = /^assets\/([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(href);
      return Boolean(match && attachments.has(match[1]!));
    },
    resolveImage: (href) => {
      const match = /^assets\/([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(href);
      if (!match || !attachments.has(match[1]!)) return null;
      return /\.(?:svg|png|jpe?g|webp)$/i.test(match[1]!) ? attachments.get(match[1]!)! : null;
    },
  });
  const html = rendered.html.replace(/href="assets\/([A-Za-z0-9][A-Za-z0-9._-]*)"/g, (_all, name: string) => `href="${attachments.get(name)!}"`);
  return { ...rendered, html, title, hasTitleHeading: heading === title, investigations, attachments: [...attachments.entries()].map(([name, url]) => ({ name, url })) };
}

export function activePublicBackingNotes(notes: BackingNoteRecord[] | undefined, status: string, distributionStatus?: string | null): BackingNoteRecord[] {
  return status !== 'active' || distributionStatus === 'private' ? [] : (notes ?? []).filter((note) => note && typeof note.note_id === 'string');
}
