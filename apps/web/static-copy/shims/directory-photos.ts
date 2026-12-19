/** The static copy has no photo proxy, so it lists no state officeholder photos. */
import { z } from 'zod';

export const DirectoryPhotoSchema = z.object({
  url: z.string(),
  licence: z.string(),
  licenceUrl: z.string().nullable(),
  credit: z.string().nullable(),
  file: z.string(),
});
export const directoryPhoto = (_id: string): z.infer<typeof DirectoryPhotoSchema> | null => null;
