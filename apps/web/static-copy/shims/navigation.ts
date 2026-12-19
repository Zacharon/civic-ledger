import { go } from './location';

export const useRouter = () => ({
  push: (href: string) => go(href),
  replace: (href: string) => go(href, true),
  refresh: () => window.location.reload(),
  prefetch: () => {},
});
export const usePathname = () => window.location.pathname;
export const useSearchParams = () => new URLSearchParams(window.location.search);
export function redirect(href: string): never {
  window.location.replace(href);
  throw new Error('redirect');
}
export function notFound(): never {
  throw new Error('not found');
}
