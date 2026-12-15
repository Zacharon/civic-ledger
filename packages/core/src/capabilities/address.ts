import { z } from 'zod';
import { defineCapability } from '../capability';

const geography = z.object({
  BASENAME: z.string().optional(),
  NAME: z.string().optional(),
  GEOID: z.string().optional(),
});
const response = z.object({
  result: z.object({
    addressMatches: z.array(
      z.object({
        addressComponents: z.object({ state: z.string().regex(/^[A-Z]{2}$/) }),
        geographies: z.record(z.string(), z.array(geography)),
      }),
    ),
  }),
});
const area = z.object({
  state: z.string(),
  district: z.number(),
  congress: z.number(),
  city: z.string().nullable(),
  county: z.string().nullable(),
  upper: z.string().nullable(),
  lower: z.string().nullable(),
  vintage: z.string(),
});
export const addressLookup = defineCapability({
  name: 'address.lookup',
  version: 1,
  kind: 'read',
  audience: 'public',
  summary:
    'Only with explicit consent, send a US street address to the Census Bureau to identify districts. Returns geographic identifiers only. Do not supply an address without permission.',
  input: z.strictObject({ address: z.string().trim().min(8).max(200), consent: z.literal(true) }),
  output: z.object({
    status: z.enum(['matched', 'ambiguous', 'unmatched', 'unavailable']),
    area: area.nullable(),
  }),
  async handler(ctx, { address }) {
    const unavailable = { status: 'unavailable' as const, area: null };
    if (process.env.NEXT_PUBLIC_CIVIC_LEDGER_DEMO === '1') return unavailable;
    const day = ctx.today ?? new Date().toISOString().slice(0, 10);
    const congress = day < '2027-01-03' ? 119 : 120;
    const vintage = congress === 119 ? 'ACS2025_Current' : 'ACS2026_Current';
    const url = new URL('https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress');
    url.search = new URLSearchParams({
      address,
      benchmark: 'Public_AR_Current',
      vintage,
      format: 'json',
    }).toString();
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(9000),
      });
      if (!res.ok) return unavailable;
      const matches = response.parse(await res.json()).result.addressMatches;
      const [match] = matches;
      if (!match) return { status: 'unmatched' as const, area: null };
      if (matches.length !== 1) return { status: 'ambiguous' as const, area: null };
      const one = (key: string) => {
        const rows = match.geographies[key];
        return rows?.length === 1 ? rows[0] : undefined;
      };
      const code = one(`${congress}th Congressional Districts`)?.GEOID;
      if (
        !code ||
        !/^\d{4}$/.test(code) ||
        code.slice(0, 2) !== one('States')?.GEOID ||
        Number(code.slice(2)) > 53
      )
        return unavailable;
      const legislative = (side: string) =>
        one(`${congress === 119 ? '2024' : '2026'} State Legislative Districts - ${side}`)
          ?.BASENAME ?? null;
      return {
        status: 'matched' as const,
        area: {
          state: match.addressComponents.state,
          district: Number(code.slice(2)),
          congress,
          vintage,
          city: one('Incorporated Places')?.BASENAME ?? null,
          county: one('Counties')?.NAME ?? null,
          upper: legislative('Upper'),
          lower: legislative('Lower'),
        },
      };
    } catch {
      return unavailable;
    }
  },
});
