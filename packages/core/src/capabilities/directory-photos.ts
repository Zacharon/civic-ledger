import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { z } from 'zod';
import edition from './directory-photos.json';

/**
 * Freely licensed Wikipedia lead photos of state officeholders, matched by the Open States
 * person record's own link to the article (`scripts/finance/wiki_photos.py`, reviewed edition).
 * Only public domain, CC0, CC BY and CC BY-SA files are kept, each with its licence, author or
 * credit and file page, which the page shows beside the photo.
 */
const PERSON = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const THUMB =
  /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/(?:commons|en)\/[^\s"'<>?#]+$/;
const https = z.url({ protocol: /^https$/ });

const PhotoRecord = z.object({
  person: z.string().regex(PERSON),
  article: https,
  wikidata: z.string().nullable(),
  thumb: z.string().regex(THUMB),
  width: z.int().positive(),
  height: z.int().positive(),
  file: https,
  licence: z.string().min(1),
  licenceUrl: https.nullable(),
  credit: z.string().nullable(),
});
type PhotoRecord = z.infer<typeof PhotoRecord>;

export const DirectoryPhotoSchema = z.object({
  url: z.string().describe('Site-relative address of the photo, served from this site'),
  width: z.int(),
  height: z.int(),
  article: https.describe('The English Wikipedia article this is the lead photo of'),
  file: https.describe('The file page: author, licence and history'),
  licence: z.string().describe('Licence as the file page states it'),
  licenceUrl: https.nullable(),
  credit: z.string().nullable().describe('Author or credit as the file page states it'),
  sourceUrl: z.string().describe('The Wikimedia thumbnail the site serves'),
  retrieved: z.string().describe('When the licence and credit were read'),
});
export type DirectoryPhoto = z.infer<typeof DirectoryPhotoSchema>;

/** Characters of the thumbnail URL's sha256 used as the cache key. */
const KEY_LENGTH = 12;
let cache: Map<string, PhotoRecord> | undefined;

function load(): Map<string, PhotoRecord> {
  const bytes = gunzipSync(Buffer.from(edition.records, 'base64'));
  if (createHash('sha256').update(bytes).digest('hex') !== edition.sha256) {
    throw new Error('directory-photos.json records do not match their sha256');
  }
  const rows = PhotoRecord.array().parse(JSON.parse(bytes.toString('utf8')));
  return new Map(rows.map((row) => [row.person, row]));
}

const photos = () => {
  cache ??= load();
  return cache;
};

/** The Open States person UUID of a directory officeholder record id (`ocd-person/<uuid>#n`). */
export function personUuid(recordId: string): string | null {
  const match = /^ocd-person\/([0-9a-f-]{36})#\d+$/.exec(recordId);
  return match?.[1] && PERSON.test(match[1]) ? match[1] : null;
}

const keyOf = (thumb: string) =>
  createHash('sha256').update(thumb).digest('hex').slice(0, KEY_LENGTH);

/** Photo facts for a directory record, or null when none is on file. */
export function directoryPhoto(recordId: string): DirectoryPhoto | null {
  const person = personUuid(recordId);
  const row = person ? photos().get(person) : undefined;
  if (!person || !row) return null;
  return {
    url: `/directory/photo/${person}?v=${keyOf(row.thumb)}`,
    width: row.width,
    height: row.height,
    article: row.article,
    file: row.file,
    licence: row.licence,
    licenceUrl: row.licenceUrl,
    credit: row.credit,
    sourceUrl: row.thumb,
    retrieved: edition.retrieved,
  };
}

/** The one upstream file the photo route may fetch for a person, and its cache key. */
/** Coverage of the served edition, so pages can state how many officeholders have a photo. */
export function directoryPhotoCoverage(): { photos: number; linked: number; retrieved: string } {
  return { photos: edition.count, linked: edition.people, retrieved: edition.retrieved };
}

export function directoryPhotoSource(person: string): { thumb: string; key: string } | null {
  if (!PERSON.test(person)) return null;
  const row = photos().get(person);
  return row ? { thumb: row.thumb, key: keyOf(row.thumb) } : null;
}
