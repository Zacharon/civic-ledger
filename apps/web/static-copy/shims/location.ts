/**
 * One URL store for the browser-rendered pages: a same-page change re-renders, no reload.
 * Every history write counts, so the router shim and `nuqs` need no wiring of their own.
 */
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};
for (const method of ['pushState', 'replaceState'] as const) {
  const write = window.history[method].bind(window.history);
  window.history[method] = (...args) => {
    const before = window.location.search;
    write(...args);
    if (window.location.search !== before) queueMicrotask(changed);
  };
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
}

export function go(href: string, replace = false) {
  const url = new URL(href, window.location.href);
  if (url.origin !== window.location.origin || url.pathname !== window.location.pathname) {
    window.location[replace ? 'replace' : 'assign'](url.href);
    return;
  }
  window.history[replace ? 'replaceState' : 'pushState'](null, '', url.href);
}
