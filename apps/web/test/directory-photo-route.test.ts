import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { directoryPhoto, directoryPhotoSource } from '@civic-ledger/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../app/directory/photo/[person]/route';

/**
 * `/directory/photo/<person>` serves one state officeholder's Wikipedia lead photo from this
 * site. It may fetch only the thumbnail the reviewed edition lists for that person, and only
 * passes on a small JPEG or PNG. No test reaches the network: `fetch` is replaced.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);

function call(person: string, query = '') {
  return GET(new Request(`https://tabulist.test/directory/photo/${person}${query}`), {
    params: Promise.resolve({ person }),
  });
}

/** Any person the reviewed edition has a photo for. */
function listedPerson() {
  const file = new URL(
    '../../../packages/core/src/capabilities/directory-photos.json',
    import.meta.url,
  );
  const edition = JSON.parse(readFileSync(file, 'utf8')) as { records: string };
  const rows = JSON.parse(gunzipSync(Buffer.from(edition.records, 'base64')).toString()) as Array<{
    person: string;
  }>;
  const person = rows[0]?.person;
  if (!person) throw new Error('edition lists no photos');
  return person;
}

afterEach(() => vi.unstubAllGlobals());

describe('directory photo route', () => {
  it('fetches only the listed thumbnail and serves it with the immutable key', async () => {
    const person = listedPerson();
    const source = directoryPhotoSource(person);
    const fetched: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        fetched.push(url);
        return new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } });
      }),
    );
    const res = await call(person, `?v=${source?.key}`);
    expect(res.status).toBe(200);
    expect(fetched).toEqual([source?.thumb]);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('cache-control')).toBe(
      'public, max-age=31536000, s-maxage=31536000, immutable',
    );
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
  });

  it('redirects any other key, or none, to the current one without fetching', async () => {
    const person = listedPerson();
    const key = directoryPhotoSource(person)?.key;
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const query of ['', '?v=000000000000', '?v=1', `?v=${key}&x=1`]) {
      const res = await call(person, query);
      expect(res.status, query).toBe(308);
      expect(res.headers.get('location')).toBe(`/directory/photo/${person}?v=${key}`);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('is 404 for an unknown or malformed person, without fetching', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const person of ['00000000-0000-0000-0000-000000000000', '..%2Fetc', 'x'.repeat(36)]) {
      expect((await call(person)).status).toBe(404);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refuses anything but a small JPEG or PNG from upstream', async () => {
    const person = listedPerson();
    const key = `?v=${directoryPhotoSource(person)?.key}`;
    // No content-length: the cap must hold while the body streams in.
    const chunked = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(400_000));
      },
    });
    for (const upstream of [
      new Response('<html>', { headers: { 'content-type': 'text/html' } }),
      new Response(JPEG, { status: 404, headers: { 'content-type': 'image/jpeg' } }),
      new Response(new Uint8Array(1_000_001), { headers: { 'content-type': 'image/jpeg' } }),
      new Response(new Uint8Array(0), { headers: { 'content-type': 'image/png' } }),
      new Response(chunked, { headers: { 'content-type': 'image/jpeg' } }),
    ]) {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => upstream),
      );
      const res = await call(person, key);
      expect(res.status).toBe(502);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('is 502 when upstream cannot be reached', async () => {
    const person = listedPerson();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('network down');
      }),
    );
    expect((await call(person, `?v=${directoryPhotoSource(person)?.key}`)).status).toBe(502);
  });

  it('gives directory rows the same address and key the route accepts', async () => {
    const person = listedPerson();
    const photo = directoryPhoto(`ocd-person/${person}#0`);
    expect(photo?.url).toBe(`/directory/photo/${person}?v=${directoryPhotoSource(person)?.key}`);
    expect(directoryPhoto('pdc-123')).toBeNull();
  });
});
