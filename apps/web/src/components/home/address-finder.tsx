'use client';
import type { CapabilityOutput } from '@civic-ledger/core';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';

type Result = CapabilityOutput<'address.lookup'>;
export function AddressFinder() {
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const input = new FormData(form);
    setResult(undefined);
    setBusy(true);
    try {
      const res = await fetch('/api/v1/address.lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: input.get('street'), consent: input.has('consent') }),
        cache: 'no-store',
      });
      if (!res.ok) throw Error();
      setResult(await res.json());
      form.reset();
    } catch {
      setResult({ status: 'unavailable', area: null });
    } finally {
      setBusy(false);
    }
  }
  const area = result?.area;
  return (
    <details className="border-t border-rule mt-5 pt-4" id="address">
      <summary className="cursor-pointer font-semibold text-accent">
        Find districts by street address
      </summary>
      <form
        className="grid gap-3 mt-4"
        method="post"
        onSubmit={submit}
        onChange={() => setResult(undefined)}
        autoComplete="off"
      >
        <label className="font-semibold">
          Street, city, state and ZIP
          <input
            required
            name="street"
            type="text"
            minLength={8}
            maxLength={200}
            disabled={busy}
            className="field w-full block mt-1 font-normal"
          />
        </label>
        <label className="flex gap-2 items-start text-sm">
          <input type="checkbox" required name="consent" disabled={busy} className="mt-1" />
          Send this address through Tabulist to the U.S. Census Bureau for this lookup. You can use
          the manual district search instead.
        </label>
        <button className="btn btn-primary justify-self-start" type="submit" disabled={busy}>
          {busy ? 'Looking up districts…' : 'Find districts'}
        </button>
      </form>
      <div aria-live="polite" className="mt-3 text-sm">
        {area ? (
          <>
            <Link
              className="link font-semibold"
              href={`/explore?state=${area.state}&district=${area.district}`}
            >
              See members of Congress for {area.state} · {area.district || 'At large'}
            </Link>
            <p className="my-2">
              Census {area.vintage.split('_')[0]} · {area.congress}th Congress. Verify boundaries
              with your election office.
            </p>
            <ul className="space-y-2">
              {(
                [
                  [area.upper, area.state === 'NE' ? 'Legislature' : 'State senate'],
                  [area.lower, 'State house'],
                ] as const
              ).map(
                ([d, chamber]) =>
                  d && (
                    <li key={chamber}>
                      <Link
                        className="link"
                        href={
                          '/directory?' +
                          new URLSearchParams({
                            state: area.state,
                            kind: 'Officeholder',
                            level: 'State',
                            district: d,
                            q: chamber,
                          })
                        }
                      >
                        {chamber} · District {d}
                      </Link>
                    </li>
                  ),
              )}
              {[area.county, area.city].map(
                (place) =>
                  place && (
                    <li key={place}>
                      <Link
                        className="link"
                        href={
                          '/directory?' +
                          new URLSearchParams({
                            state: area.state,
                            kind: 'Officeholder',
                            place:
                              area.state === 'NY' && place === 'New York' ? 'New York City' : place,
                          })
                        }
                      >
                        Browse {place} offices
                      </Link>
                    </li>
                  ),
              )}
            </ul>
            <p className="mt-2">
              Local links search a partial roster. Ward and school board boundaries may differ.
            </p>
          </>
        ) : result ? (
          <p>
            {result.status === 'ambiguous'
              ? 'Multiple matches. Add your ZIP code.'
              : result.status === 'unmatched'
                ? 'No address match. Check the street and ZIP code.'
                : 'District lookup unavailable. Use the state and district form.'}
          </p>
        ) : null}
      </div>
    </details>
  );
}
