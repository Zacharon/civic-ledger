/**
 * Static assets cannot vary by query string. This maps the filtered Races, Policy and
 * Frameworks URLs to the page the build saved for each, and says so when it saved none.
 */
import { variantKey } from './variant-key.js';
import variants from './variants.json';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const key = variantKey(url);
    if (!key.includes('?') || !['GET', 'HEAD'].includes(request.method))
      return env.ASSETS.fetch(request);
    const file = Object.hasOwn(variants, key) ? variants[key] : undefined;
    if (file) return env.ASSETS.fetch(new Request(new URL(file, url), request));
    const response = await env.ASSETS.fetch(new Request(new URL(url.pathname, url), request));
    return new HTMLRewriter()
      .on('main', {
        element(main) {
          main.prepend(
            '<p role="status" class="page-frame py-3 text-sm"><strong>This filtered view is not in the static copy.</strong> The unfiltered page is shown.</p>',
            { html: true },
          );
        },
      })
      .transform(response);
  },
};
