/**
 * Every internal link, image, script and stylesheet in the saved pages must name a saved file.
 * Query strings are left to the Worker and the browser code.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function brokenLinks(dist: string): Map<string, string> {
  const broken = new Map<string, string>();
  const isFile = (path: string) => existsSync(path) && statSync(path).isFile();
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.html')) {
        const html = readFileSync(path, 'utf8');
        for (const [, url = ''] of html.matchAll(/(?:href|src)="(\/(?!\/)[^"?#]*)/g)) {
          const target = url === '/' ? 'index.html' : decodeURIComponent(url.slice(1));
          if (!isFile(join(dist, target)) && !isFile(join(dist, `${target}.html`)))
            broken.set(url, path);
        }
      }
    }
  };
  walk(dist);
  return broken;
}
