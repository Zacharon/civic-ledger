import { directoryPhotoSource } from '@civic-ledger/core';
import { DEMO_BUILD } from '../../../../src/lib/demo';

/**
 * `/directory/photo/<person>?v=<key>`: a state officeholder's Wikipedia lead photo, served from
 * this site so pages keep `img-src 'self'` and readers' browsers never contact a third party.
 *
 * The route fetches only the one thumbnail the reviewed edition lists for that person (never a
 * URL from the request), checks it is a small JPEG or PNG, and lets the CDN keep it. The licence,
 * credit and file page travel with the photo facts in `directory.list`.
 */
export const dynamic = 'force-dynamic';

const MAX_BYTES = 1_000_000;
const TYPES = new Set(['image/jpeg', 'image/png']);
const AGENT = 'Tabulist public photo collector';

interface RouteContext {
  params: Promise<{ person: string }>;
}

const notFound = () =>
  new Response('Not found', {
    status: 404,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=300',
    },
  });

export async function GET(request: Request, { params }: RouteContext): Promise<Response> {
  if (DEMO_BUILD) return notFound();
  const { person } = await params;
  const source = directoryPhotoSource(person);
  if (!source) return notFound();

  let upstream: Response;
  try {
    upstream = await fetch(source.thumb, {
      headers: { 'user-agent': AGENT, accept: 'image/jpeg,image/png' },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return badGateway();
  }
  const type = upstream.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
  const length = Number(upstream.headers.get('content-length') ?? '0');
  if (!upstream.ok || !TYPES.has(type) || length > MAX_BYTES) return badGateway();
  const bytes = await upstream.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return badGateway();

  // Only a request carrying the current key may be cached as immutable. Vercel's CDN keeps a
  // function response only with s-maxage, and keys it by the full URL, query included.
  const keyed = new URL(request.url).searchParams.get('v') === source.key;
  return new Response(bytes, {
    status: 200,
    headers: {
      'content-type': type,
      'content-length': String(bytes.byteLength),
      'cache-control': keyed
        ? 'public, max-age=31536000, s-maxage=31536000, immutable'
        : 'public, max-age=3600, s-maxage=86400',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'cross-origin-resource-policy': 'same-origin',
    },
  });
}

function badGateway() {
  return new Response('The photo could not be fetched', {
    status: 502,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
