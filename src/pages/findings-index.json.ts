import { readFindingsIndex } from '../lib/findings';

export const prerender = true;

const emptyFindingsIndex = new TextEncoder().encode(
  '{"publication_format_version":1,"findings":[]}',
);

export async function GET(): Promise<Response> {
  const index = await readFindingsIndex();
  const body = (index ?? emptyFindingsIndex).slice().buffer as ArrayBuffer;
  return new Response(body, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
