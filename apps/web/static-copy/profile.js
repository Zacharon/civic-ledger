/**
 * Saved profiles cannot vary by query string, so a comparison carried in `?compare=` is applied
 * here to the compare button. Mirrors the choices in app/people/[slug]/page.tsx.
 */
(() => {
  const chosen = new URLSearchParams(location.search).get('compare');
  const link = document.querySelector('[data-compare-action]');
  if (!chosen || !link) return;
  const slug = location.pathname.split('/')[2];
  const ids = [...new Set(chosen.split(','))]
    .filter((id) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id))
    .slice(0, 4);
  if (ids.length === 0) return;
  const added = ids.includes(slug);
  const full = !added && ids.length >= 4;
  link.href = `/compare?ids=${(added || full ? ids : [...ids, slug]).join(',')}`;
  link.textContent = added
    ? 'Back to comparison'
    : full
      ? 'Comparison full (4 of 4)'
      : `Add to comparison (${ids.length + 1} of 4)`;
})();
