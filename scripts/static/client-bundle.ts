/**
 * Bundles the browser code of the static copy: the search pages' own components, with their
 * server imports pointed at apps/web/static-copy/shims.
 */
import { join } from 'node:path';
import { build } from 'esbuild';
import { root, webDir } from '../site/bundle';

const staticDir = join(webDir, 'static-copy');

export async function bundleClient(outdir: string): Promise<void> {
  const shim = (name: string) => join(staticDir, 'shims', name);
  await build({
    entryPoints: [join(staticDir, 'client.tsx')],
    outdir,
    bundle: true,
    splitting: true,
    format: 'esm',
    minify: true,
    jsx: 'automatic',
    tsconfig: join(webDir, 'tsconfig.json'),
    inject: [join(staticDir, 'buffer.js')],
    define: {
      'process.env.NODE_ENV': '"production"',
      'process.env.NEXT_PUBLIC_CIVIC_LEDGER_STATIC': '"1"',
      'process.env.NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT': '"1"',
      'process.env.NEXT_PUBLIC_CIVIC_LEDGER_DEMO': '""',
      'process.env.NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT_AT': JSON.stringify(
        process.env.STATIC_SNAPSHOT_AT ?? '',
      ),
    },
    alias: {
      '@civic-ledger/core': shim('core.ts'),
      '@civic-ledger/db': join(root, 'packages', 'db', 'src', 'schema', 'index.ts'),
      'next/link': shim('link.tsx'),
      'next/navigation': shim('navigation.ts'),
      'node:zlib': shim('zlib.ts'),
    },
    plugins: [
      {
        name: 'static-stubs',
        setup(b) {
          // Pages import it as `@/server/capabilities`, its server-side neighbours relatively.
          b.onResolve({ filter: /(^@\/server\/|^\.\/)capabilities$/ }, (args) =>
            args.path.startsWith('@/') || args.importer.startsWith(join(webDir, 'src', 'server'))
              ? { path: shim('capabilities.ts') }
              : undefined,
          );
          b.onResolve({ filter: /^\.\/directory-photos$/ }, () => ({
            path: shim('directory-photos.ts'),
          }));
          b.onResolve({ filter: /^server-only$/ }, () => ({ path: 'none', namespace: 'empty' }));
          b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: '' }));
        },
      },
    ],
  });
}
