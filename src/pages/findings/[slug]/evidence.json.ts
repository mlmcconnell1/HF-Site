import { discoveryDocuments } from '../../../lib/discovery';

export const prerender = true;

export async function getStaticPaths() {
  const { portfolio } = await discoveryDocuments();
  return portfolio.records.map(record => ({ params: { slug: record.slug }, props: { record } }));
}

export function GET({ props }: { props: { record: unknown } }): Response {
  return Response.json(props.record);
}
