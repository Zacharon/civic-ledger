import { type ComponentProps, type ReactNode, Suspense } from 'react';
import { STATIC_BUILD } from '@/lib/demo';

/**
 * `<Suspense>` for a late part of a page. A static copy saves whole pages with no scripts, so
 * it waits for the part instead of streaming it.
 */
export function Boundary(props: ComponentProps<typeof Suspense>): ReactNode {
  return STATIC_BUILD ? props.children : <Suspense {...props} />;
}
