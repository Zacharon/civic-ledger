import { directoryPhotoSource } from '@civic-ledger/core';
import { DEMO_BUILD } from '../../../../src/lib/demo';

/**
 * `/directory/photo/<person>?v=<key>`: a state officeholder's Wikipedia lead photo, served from
 * this site so pages keep `img-src 'self'` and readers' browsers never contact a third party.
 *
 * The route fetches only the one thumbnail the reviewed edition lists for that person (never a
 * URL from the request), checks it is a small JPEG or PNG, and lets the CDN keep it. The licence,
 * credit and file page travel with the photo facts in `directory.list`.
 *
 * Only the current key is ever fetched: any other `?v=`, or none, is redirected to it. Otherwise
 * each new query string would be a fresh CDN entry, and a loop over them would send one upstream
 * fetch per request.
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
  const url = new URL(request.url);
  if (url.searchParams.get('v') !== source.key || url.searchParams.size !== 1) {
    return new Response(null, {
      status: 308,
      headers: {
        location: `/directory/photo/${person}?v=${source.key}`,
        'cache-control': 'public, max-age=3600, s-maxage=86400',
      },
    });
  }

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
  if (!upstream.ok || !TYPES.has(type) || length > MAX_BYTES || !upstream.body) {
    await upstream.body?.cancel().catch(() => {});
    return badGateway();
  }
  const bytes = await readCapped(upstream.body, MAX_BYTES).catch(() => null);
  if (!bytes || bytes.byteLength === 0) return badGateway();

  // Vercel's CDN keeps a function response only with s-maxage. The URL carries the current key,
  // so the bytes behind it never change.
  return new Response(bytes, {
    status: 200,
    headers: {
      'content-type': type,
      'content-length': String(bytes.byteLength),
      'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'cross-origin-resource-policy': 'same-origin',
    },
  });
}

/** The whole body, or null as soon as it passes `limit` bytes (a missing content-length too). */
async function readCapped(body: ReadableStream<Uint8Array>, limit: number) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function badGateway() {
  return new Response('The photo could not be fetched', {
    status: 502,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
