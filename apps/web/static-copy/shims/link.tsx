import type { AnchorHTMLAttributes } from 'react';

export default function Link({
  prefetch: _prefetch,
  scroll: _scroll,
  replace: _replace,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  prefetch?: boolean;
  scroll?: boolean;
  replace?: boolean;
}) {
  return <a {...props} />;
}
