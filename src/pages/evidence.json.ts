import { discoveryDocuments } from '../lib/discovery';

export const prerender = true;

export async function GET(): Promise<Response> {
  const { portfolio } = await discoveryDocuments();
  return Response.json(portfolio, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
