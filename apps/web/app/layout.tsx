import type { Metadata, Viewport } from 'next';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { type ReactNode, Suspense } from 'react';
import { DemoBanner } from '@/components/demo-banner';
import { NavigationProgress } from '@/components/navigation-progress';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { DEMO_BUILD } from '@/lib/demo';
import { instrumentSans, newsreader } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Civic Ledger', template: '%s · Civic Ledger' },
  description:
    'Campaign money, roll-call votes, independent scores, promises and platforms for U.S. members of Congress, with every number linked to its source.',
  // The demo's invented records must not show up in search results as if they were real.
  ...(DEMO_BUILD ? { robots: { index: false, follow: false } } : {}),
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f5ef' },
    { media: '(prefers-color-scheme: dark)', color: '#121412' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${newsreader.variable} ${instrumentSans.variable}`}>
      <body className="flex min-h-dvh flex-col bg-paper font-sans text-ink antialiased">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <DemoBanner />
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <NuqsAdapter>
          <SiteHeader />
          <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
            {children}
          </main>
          <SiteFooter />
        </NuqsAdapter>
      </body>
    </html>
  );
}
