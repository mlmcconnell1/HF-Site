import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeStringify from 'rehype-stringify';
import { SKIP, visit } from 'unist-util-visit';
import type { Root as MdastRoot, Definition, Heading, Image, ImageReference, Link, LinkReference } from 'mdast';
import type { Element, Root as HastRoot } from 'hast';
import type { Plugin } from 'unified';
import type { Options as SanitizeSchema } from 'rehype-sanitize';

export interface MarkdownFigureArtifact {
  path: string;
  csvPath: string;
  findingId: string;
}

export interface MarkdownFigure {
  path: string;
  alt: string;
  csvPath: string;
  findingId: string;
  section: 'caveat' | 'research';
  sourceOffset: number;
}

export interface MarkdownOptions {
  slug: string;
  /** Must verify site routes, package-relative files, and authored same-page fragments. */
  internalTargetExists: (href: string) => boolean;
  /** Opt-in resolver for explicitly verified images; omitted editorial images remain forbidden. */
  resolveImage?: (href: string) => string | null;
  headingIdPrefix?: string;
  /** A note's opening heading can serve as its section title. */
  noteHeading?: 'authored' | 'separate';
}

export interface PublicationMarkdownOptions extends MarkdownOptions {
  artifacts: MarkdownFigureArtifact[];
  declaredDataPaths: string[];
  citedFindingIds: string[];
  status?: string;
  supersededBy?: string | null;
  knownFindingSlugs?: string[];
  figurePresentation?: (figure: MarkdownFigure) => { title: string; description: string };
}

export interface RenderedMarkdown {
  narrativeHtml: string;
  caveatHtml: string;
  researchHtml: string;
  figures: MarkdownFigure[];
  warnings: string[];
  /** The validated target for the LifecycleBanner; source paragraph is omitted. */
  supersessionHref: string | null;
}

const reservedHeadings = new Map([
  ["how sure are we", 'caveat'],
  ['for researchers', 'research'],
]);

interface TextNode { type: string; value?: string; children?: TextNode[] }

function plainText(node: TextNode): string {
  if (node.type === 'text' || node.type === 'inlineCode') return node.value ?? '';
  if ('children' in node) return (node.children ?? []).map(plainText).join('');
  return '';
}

export function openingHeading(source: string): string {
  const first = unified().use(remarkParse).use(remarkGfm).parse(source).children[0];
  return first?.type === 'heading' && first.depth <= 2 ? plainText(first).trim() : '';
}

function sourceOffset(node: { position?: { start?: { offset?: number }; end?: { offset?: number } } }, edge: 'start' | 'end', slug: string): number {
  const offset = node.position?.[edge]?.offset;
  if (offset === undefined) throw new Error(`[${slug}] Markdown parser did not provide source positions.`);
  return offset;
}

function normalizedHeading(value: string): string {
  return value.toLocaleLowerCase('en').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function hasRawHtml(tree: MdastRoot): boolean {
  let found = false;
  visit(tree, (node) => { if (node.type === 'html') found = true; });
  return found;
}

function safeLocalPath(href: string): boolean {
  const path = href.split(/[?#]/, 1)[0] ?? '';
  let decodedPath = path;
  try {
    decodedPath = decodeURIComponent(path);
  } catch {
    return false;
  }
  if (/[\\\u0000-\u001f\u007f]/.test(href) || /[\\\u0000-\u001f\u007f]/.test(decodedPath) || decodedPath.startsWith('//')) return false;
  const segments = decodedPath.split('/');
  let depth = 0;
  for (const segment of segments) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (depth === 0) {
        return false;
      }
      depth -= 1;
    } else {
      depth += 1;
    }
  }
  return true;
}

function validateHref(href: string, options: MarkdownOptions): 'external' | 'internal' {
  if (/[\\\u0000-\u001f\u007f]/.test(href)) {
    throw new Error(`[${options.slug}] Markdown link contains a backslash or control character: ${href}`);
  }
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(href)?.[1]?.toLowerCase();
  if (scheme) {
    if (scheme === 'http' || scheme === 'https') return 'external';
    if (scheme === 'mailto') return 'external';
    throw new Error(`[${options.slug}] Markdown link uses disallowed scheme: ${href}`);
  }
  if (href.startsWith('#')) {
    if (!options.internalTargetExists(href)) throw new Error(`[${options.slug}] Markdown fragment target does not exist: ${href}`);
    return 'internal';
  }
  if (!safeLocalPath(href)) {
    throw new Error(`[${options.slug}] Markdown link escapes its allowed root: ${href}`);
  }
  if (!options.internalTargetExists(href)) {
    throw new Error(`[${options.slug}] Markdown link target does not exist: ${href}`);
  }
  return 'internal';
}

function prepareHref(href: string, options: MarkdownOptions): string {
  validateHref(href, options);
  return href.startsWith('#') ? `#user-content-${options.headingIdPrefix ?? ''}${href.slice(1)}` : href;
}

const markdownSchema: SanitizeSchema = {
  ...defaultSchema,
  clobber: ['id', 'name'],
  clobberPrefix: 'user-content-',
  tagNames: ['a', 'blockquote', 'br', 'code', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'img', 'li', 'ol', 'p', 'pre', 'section', 'strong', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'ul', 'sup'],
  protocols: { href: ['http', 'https', 'mailto'] },
  attributes: {
    a: ['href', 'id', 'ariaLabel', 'ariaDescribedBy', 'dataFootnoteBackref', 'dataFootnoteRef'],
    h1: ['id'],
    h2: ['id'],
    h3: ['id'],
    h4: ['id'],
    h5: ['id'],
    h6: ['id'],
    img: ['src', 'alt', 'title'],
    li: ['id'],
    ol: ['start'],
    section: [['className', 'footnotes'], 'dataFootnotes'],
    span: [['className', 'sr-only']],
    sup: ['id'],
    td: ['align'],
    th: ['align'],
  },
};

function recordFigure(image: Pick<Image, 'url' | 'alt' | 'position'>, options: PublicationMarkdownOptions, figures: MarkdownFigure[], section: 'narrative' | 'caveat' | 'research', sourceOffset: number): void {
  if (section === 'narrative') throw new Error(`[${options.slug}] Images are only allowed in publisher-generated Markdown sections.`);
  const path = image.url;
  const artifact = options.artifacts.find((item) => item.path === path);
  if (!artifact || !options.citedFindingIds.includes(artifact.findingId)) {
    throw new Error(`[${options.slug}] Markdown image is not a declared figure for a cited finding: ${path}`);
  }
  if (!artifact.path.startsWith('figures/') || !artifact.path.endsWith('.svg') || !safeLocalPath(artifact.path) || !artifact.csvPath.startsWith('data/') || !artifact.csvPath.endsWith('.csv') || !safeLocalPath(artifact.csvPath) || !options.declaredDataPaths.includes(artifact.csvPath)) {
    throw new Error(`[${options.slug}] Figure and CSV must be declared package-relative SVG/CSV artifacts: ${path}`);
  }
  if (figures.some((figure) => figure.path === path)) throw new Error(`[${options.slug}] Markdown repeats figure reference: ${path}`);
  figures.push({ path, alt: image.alt ?? '', csvPath: artifact.csvPath, findingId: artifact.findingId, section, sourceOffset: sourceOffset + (image.position?.start.offset ?? 0) });
}

function publicationLinks(options: PublicationMarkdownOptions, figures: MarkdownFigure[], section: 'narrative' | 'caveat' | 'research', sourceOffset: number): Plugin<[], MdastRoot> {
  return function plugin() {
    return function transformer(tree) {
      const definitions = new Map<string, Definition>();
      visit(tree, 'definition', (node) => {
        definitions.set(node.identifier, node);
        node.url = prepareHref(node.url, options);
      });
      visit(tree, (node) => {
        if (node.type === 'link') (node as Link).url = prepareHref((node as Link).url, options);
        if (node.type === 'image') recordFigure(node as Image, options, figures, section, sourceOffset);
        if (node.type === 'linkReference' || node.type === 'imageReference') {
          const reference = node as LinkReference | ImageReference;
          const definition = definitions.get(reference.identifier);
          if (!definition) throw new Error(`[${options.slug}] Markdown reference has no definition: ${reference.identifier}`);
          if (node.type === 'imageReference') {
            recordFigure({ url: definition.url, alt: (node as ImageReference).alt, position: node.position }, options, figures, section, sourceOffset);
          }
        }
      });
    };
  };
}

const externalLabels: Plugin<[], HastRoot> = function plugin() {
  return function transformer(tree) {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'a') return;
      const href = node.properties.href;
      const kind = typeof href === 'string' && (/^https?:/i.test(href) || /^mailto:/i.test(href));
      if (!kind) return;
      node.properties.rel = ['noopener', 'noreferrer'];
      node.children.push({
        type: 'element',
        tagName: 'span',
        properties: { className: ['sr-only'] },
        children: [{ type: 'text', value: ' (external)' }],
      });
    });
  };
};

function resolveSanitizedFragments(options: MarkdownOptions): Plugin<[], HastRoot> {
  return function plugin() {
    return function transformer(tree) {
      const ids = new Set<string>();
      visit(tree, 'element', (node) => {
        const id = node.properties.id;
        if (typeof id === 'string') ids.add(id);
      });
      const resolveId = (id: string) => ids.has(id) || !ids.has(`user-content-${id}`)
        ? id
        : `user-content-${id}`;
      visit(tree, 'element', (node) => {
        const descriptionIds = node.properties.ariaDescribedBy;
        if (descriptionIds) node.properties.ariaDescribedBy = descriptionIds.map(resolveId);
        if (node.tagName !== 'a' || typeof node.properties.href !== 'string' || !node.properties.href.startsWith('#')) return;
        const target = node.properties.href.slice(1);
        const sanitizedTarget = resolveId(target);
        if (ids.has(sanitizedTarget)) node.properties.href = `#${sanitizedTarget}`;
        else if (options.headingIdPrefix || !target.startsWith('user-content-')) throw new Error(`[${options.slug}] Rendered Markdown fragment target does not exist: #${target}`);
      });
    };
  };
}

function element(tagName: string, properties: Element['properties'], children: Element['children']): Element {
  return { type: 'element', tagName, properties, children };
}

const methodsDisclosures: Plugin<[], HastRoot> = () => (tree) => {
  const children: HastRoot['children'] = [];
  let body: Element | undefined;

  for (const node of tree.children) {
    if (node.type === 'element' && node.tagName === 'h3') {
      // Keep the fragment in the body so browsers reveal a linked topic.
      body = element('div', { className: ['research-details__content'], id: node.properties.id }, []);
      const heading = element('h3', {}, [{ type: 'text', value: plainText(node) }]);
      children.push(element('details', { className: ['research-details'] }, [
        element('summary', {}, [heading]),
        body,
      ]));
      continue;
    }

    if (node.type === 'element' && (node.tagName === 'h1' || node.tagName === 'h2')) body = undefined;
    if (body && node.type !== 'doctype') body.children.push(node);
    else children.push(node);
  }

  tree.children = children;
};

function publicationPresentation(
  options: PublicationMarkdownOptions,
  figures: MarkdownFigure[],
  section: 'narrative' | 'caveat' | 'research',
): Plugin<[], HastRoot> {
  return function plugin() {
    return function transformer(tree) {
      const expected = new Map(figures.filter((figure) => figure.section === section).map((figure) => [figure.path, figure]));
      const figurePresentation = options.figurePresentation;
      let tableLabel = 'Research table';
      visit(tree, 'element', (node, index, parent) => {
        if (/^h[2-6]$/.test(node.tagName)) tableLabel = plainText(node).trim() || 'Research table';
        if (!parent || index === undefined) return;
        if (node.tagName === 'table') {
          parent.children[index] = element('div', { className: ['table-frame'], role: 'region', ariaLabel: tableLabel, tabIndex: 0 }, [node]);
          return SKIP;
        }
        const child = node.children[0];
        if (!figurePresentation || node.tagName !== 'p' || node.children.length !== 1 || child?.type !== 'element' || child.tagName !== 'img') return;
        const path = child.properties.src;
        const figure = typeof path === 'string' ? expected.get(path) : undefined;
        if (!figure) return;

        expected.delete(figure.path);
        const { title, description } = figurePresentation(figure);
        const base = `/findings/${options.slug}/`;
        const image = element('img', { src: base + figure.path, alt: description, loading: 'lazy' }, []);
        const caption = element('figcaption', {}, [{ type: 'text', value: title }]);
        const download = element('a', { href: base + figure.csvPath }, [{ type: 'text', value: 'Download the plotted data (CSV)' }]);
        const downloadLine = element('p', { className: ['figure-download'] }, [download]);
        const annual = figure.path === 'figures/annual-shelter-comparisons.svg';
        const content = element('div', {
          className: ['figure-frame__content'],
          ...(annual ? { role: 'region', ariaLabel: title, tabIndex: 0 } : {}),
        }, [image]);
        const hint = annual && element('p', { className: ['figure-scroll-hint'] }, [
          { type: 'text', value: 'Swipe or use the left and right arrow keys to read the full graph.' },
        ]);
        parent.children[index] = element('figure', {
          className: annual ? ['figure-frame', 'figure-frame--annual'] : ['figure-frame'],
        }, hint ? [hint, content, downloadLine, caption] : [content, caption, downloadLine]);
        return SKIP;
      });
      if (figurePresentation && expected.size) {
        throw new Error(`[${options.slug}] Figures must be standalone Markdown images: ${[...expected.keys()].join(', ')}`);
      }
    };
  };
}

const remarkToRehype: Plugin<[], MdastRoot, HastRoot> = remarkRehype;

async function renderSegment(source: string, options: MarkdownOptions, section: 'narrative' | 'caveat' | 'research', sourceOffset = 0, publication?: { figures: MarkdownFigure[]; options: PublicationMarkdownOptions }): Promise<string> {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(publication ? publicationLinks(publication.options, publication.figures, section, sourceOffset) : editorialLinks(options))
    .use(remarkToRehype)
    .use(rehypeSlug, options.headingIdPrefix ? { prefix: options.headingIdPrefix } : undefined)
    .use(rehypeAutolinkHeadings, { behavior: 'wrap' })
    .use(rehypeSanitize, markdownSchema)
    .use(resolveSanitizedFragments(options));
  if (options.noteHeading) processor.use(() => (tree: HastRoot) => {
    // Keep sanitized IDs and local links intact while nesting each note below the page H1.
    visit(tree, 'element', node => {
      if (!/^h[1-6]$/.test(node.tagName)) return;
      if (options.noteHeading === 'authored' && node === tree.children[0]) node.tagName = 'h2';
      else node.tagName = `h${Math.min(6, Math.max(3, Number(node.tagName[1]) + 1))}`;
    });
  });
  if (publication) processor.use(publicationPresentation(publication.options, publication.figures, section));
  else if (options.slug === 'data-and-methods') processor.use(methodsDisclosures);
  const result = await processor.use(externalLabels).use(rehypeStringify).process(source);
  return String(result);
}

function editorialLinks(options: MarkdownOptions): Plugin<[], MdastRoot> {
  return function plugin() {
    return function transformer(tree) {
      const definitions = new Map<string, Definition>();
      visit(tree, 'definition', (node) => {
        definitions.set(node.identifier, node);
        node.url = prepareHref(node.url, options);
      });
      visit(tree, (node) => {
        if (node.type === 'link') (node as Link).url = prepareHref((node as Link).url, options);
        if (node.type === 'image') {
          const image = node as Image;
          const resolved = options.resolveImage?.(image.url);
          if (!resolved) throw new Error(`[${options.slug}] Editorial Markdown image is not a verified asset: ${image.url}`);
          validateHref(resolved, options);
          image.url = resolved;
        }
        if (node.type === 'linkReference' || node.type === 'imageReference') {
          const reference = node as LinkReference | ImageReference;
          const definition = definitions.get(reference.identifier);
          if (!definition) throw new Error(`[${options.slug}] Markdown reference has no definition: ${reference.identifier}`);
          if (node.type === 'imageReference') {
            const resolved = options.resolveImage?.(definition.url);
            if (!resolved) throw new Error(`[${options.slug}] Editorial Markdown image is not a verified asset: ${definition!.url}`);
            validateHref(resolved, options);
            definition!.url = resolved;
          }
        }
      });
    };
  };
}

export interface RenderedEditorialMarkdown {
  html: string;
  warnings: string[];
}

/** Copy a complete, explicitly authored prose section. Keep complex content on the finding. */
export function cardInterpretation(source: string): string[] {
  const { children } = unified().use(remarkParse).use(remarkGfm).parse(source);
  const paragraphs: string[] = [];
  let reading = false;
  for (const node of children) {
    if (node.type === 'heading' && node.depth <= 2) {
      if (reading || plainText(node).toLowerCase() === 'for researchers') break;
      reading = node.depth === 2 && plainText(node).trim().toLowerCase() === 'our interpretation';
    } else if (reading) {
      if (node.type !== 'paragraph' || node.children.some(child => child.type !== 'text')) return [];
      paragraphs.push(plainText(node));
    }
  }
  return paragraphs;
}

/** Render an editorial Markdown document with the same link policy and sanitizer. */
export async function renderEditorialMarkdown(source: string, options: MarkdownOptions): Promise<RenderedEditorialMarkdown> {
  const tree = unified().use(remarkParse).use(remarkGfm).parse(source) as MdastRoot;
  const warnings = hasRawHtml(tree) ? [`[${options.slug}] Raw HTML was stripped from editorial Markdown.`] : [];
  return { html: await renderSegment(source, options, 'narrative'), warnings };
}

/** Parse fixture Markdown by AST, enforce generated section boundaries, and render all sections safely. */
export async function renderPublicationMarkdown(source: string, options: PublicationMarkdownOptions): Promise<RenderedMarkdown> {
  const ast = unified().use(remarkParse).use(remarkGfm).parse(source) as MdastRoot;
  const topLevel = ast.children ?? [];
  const warnings: string[] = [];
  if (hasRawHtml(ast)) warnings.push(`[${options.slug}] Raw HTML was stripped from publication Markdown.`);

  const found: Array<{ name: string; node: Heading; index: number }> = [];
  topLevel.forEach((node, index) => {
    if (node.type !== 'heading' || node.depth !== 2) return;
    const name = reservedHeadings.get(normalizedHeading(plainText(node)));
    if (name) found.push({ name, node, index });
  });
  const caveatHeadings = found.filter((item) => item.name === 'caveat');
  const researchHeadings = found.filter((item) => item.name === 'research');
  if (caveatHeadings.length !== 1 || researchHeadings.length !== 1 || caveatHeadings[0]!.index >= researchHeadings[0]!.index) {
    throw new Error(`[${options.slug}] Markdown must contain exactly one 'How sure are we?' heading followed by exactly one 'For researchers' heading.`);
  }
  if (!topLevel.some((node, index) => index < caveatHeadings[0]!.index && node.type === 'heading' && normalizedHeading(plainText(node)) === "what this doesnt mean")) {
    warnings.push(`[${options.slug}] Expected narrative caveat heading 'What this doesn't mean' is missing.`);
  }

  let start = 0;
  const caveatStart = sourceOffset(caveatHeadings[0]!.node, 'start', options.slug);
  const researchStart = sourceOffset(researchHeadings[0]!.node, 'start', options.slug);
  const researchContentStart = sourceOffset(researchHeadings[0]!.node, 'end', options.slug);
  let narrativeEnd = caveatStart;
  let supersessionHref: string | null = null;
  const leading = topLevel[0];
  if (leading?.type === 'paragraph') {
    const links = leading.children.filter((node): node is Link => node.type === 'link');
    const hasParentRelative = links.some((link) => link.url?.startsWith('../'));
    const match = /^This finding was superseded\.$/.test(plainText(leading)) && links.length === 1 && links[0]!.url === `../${options.supersededBy}/`;
    if (hasParentRelative && !match) throw new Error(`[${options.slug}] Unmatched parent-relative Markdown link is not allowed.`);
    if (match) {
      if (options.status !== 'superseded' || !options.supersededBy || !options.knownFindingSlugs?.includes(options.supersededBy)) {
        throw new Error(`[${options.slug}] Supersession link does not resolve to its declared replacement.`);
      }
      supersessionHref = `/findings/${options.supersededBy}/`;
      start = sourceOffset(leading, 'end', options.slug);
      narrativeEnd = Math.max(start, caveatStart);
    }
  }
  if (options.status !== 'superseded' && options.supersededBy) {
    throw new Error(`[${options.slug}] superseded_by is set for a non-superseded Markdown package.`);
  }
  const figures: MarkdownFigure[] = [];
  return {
    narrativeHtml: await renderSegment(source.slice(start, narrativeEnd), options, 'narrative', start, { figures, options }),
    caveatHtml: await renderSegment(source.slice(caveatStart, researchStart), options, 'caveat', caveatStart, { figures, options }),
    researchHtml: await renderSegment(source.slice(researchContentStart), options, 'research', researchContentStart, { figures, options }),
    figures,
    warnings,
    supersessionHref,
  };
}
