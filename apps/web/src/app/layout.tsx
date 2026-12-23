import { Anton, DM_Mono, DM_Sans } from 'next/font/google';

import { AppFooter } from '@/components/app-footer';
import { JsonLd } from '@/components/json-ld';
import { NavBar } from '@/components/nav-bar';
import { Providers } from '@/components/providers';
import { ServiceWorkerInitializer } from '@/components/service-worker-initializer';
import { StaleDataBanner } from '@/components/stale-data-banner';
import { TamaguiClientProvider } from '@/components/tamagui-provider';
import { WebMcpRegistration } from '@/components/webmcp-registration';
import { rootMetadata, rootViewport } from '@/lib/metadata';
import { buildOrganizationSchema, buildWebSiteSchema } from '@/lib/structured-data';

import '../../public/tamagui.css';
import './globals.css';

const API_ORIGIN = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';

export const metadata = rootMetadata;
export const viewport = rootViewport;

const display = Anton({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-touchline',
  display: 'swap',
  preload: false,
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const dmMono = DM_Mono({
  subsets: ['latin'],
  variable: '--font-dm-mono',
  weight: ['400', '500'],
  display: 'optional',
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cfBeaconToken = process.env.NEXT_PUBLIC_CF_BEACON_TOKEN;

  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${dmMono.variable} ${display.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href={API_ORIGIN} crossOrigin="anonymous" />
      </head>
      <body>
        <TamaguiClientProvider>
          <Providers>
            <NavBar />
            <StaleDataBanner />
            <ServiceWorkerInitializer />
            {children}
            <AppFooter />
            <WebMcpRegistration />
          </Providers>
        </TamaguiClientProvider>
        <JsonLd nodes={[buildOrganizationSchema(), buildWebSiteSchema()]} />
        {cfBeaconToken ? (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: cfBeaconToken })}
          />
        ) : null}
      </body>
    </html>
  );
}
