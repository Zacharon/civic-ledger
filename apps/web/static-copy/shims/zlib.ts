/** `gunzipSync` and the one `Buffer.from(base64)` use in the bundled record editions. */
import { gunzipSync as inflate, strFromU8 } from 'fflate';

export const gunzipSync = (bytes: Uint8Array) => {
  const out = inflate(bytes);
  return { toString: () => strFromU8(out) };
};
export const Buffer = {
  from: (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
};
