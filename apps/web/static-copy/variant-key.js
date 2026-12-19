const TRACKING = /^(utm_\w+|fbclid|gclid|msclkid|ref)$/;

/** Path plus its non-empty parameters in a fixed order; the build and the Worker must agree. */
export function variantKey(url) {
  const params = [...url.searchParams].filter(
    ([name, value]) => value !== '' && !TRACKING.test(name) && !(name === 'page' && value === '1'),
  );
  params.sort(([a, x], [b, y]) => a.localeCompare(b) || x.localeCompare(y));
  const query = new URLSearchParams(params).toString();
  return query ? `${url.pathname}?${query}` : url.pathname;
}
