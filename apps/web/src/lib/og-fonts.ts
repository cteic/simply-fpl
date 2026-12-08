import { fetchWithTimeout } from '@/lib/fetch-with-timeout';

const DM_MONO_URL = 'https://fonts.gstatic.com/s/dmmono/v16/aFTR7PB1QTsUX8KYvumzIYQ.ttf';
const DM_SANS_URL =
  'https://fonts.gstatic.com/s/dmsans/v17/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAkJxhTg.ttf';
// TODO: bundle DM Mono + DM Sans as local woff2 assets to eliminate this runtime network dep
const FONT_TIMEOUT_MS = 3000;

export type OgFontWeight = 500 | 700;

export interface OgFont {
  name: string;
  data: ArrayBuffer;
  style: 'normal';
  weight: OgFontWeight;
}

export async function loadOgFonts(sansWeights: readonly OgFontWeight[]): Promise<OgFont[]> {
  const [dmMonoResult, dmSansResult] = await Promise.all([
    fetchWithTimeout(new URL(DM_MONO_URL), FONT_TIMEOUT_MS),
    fetchWithTimeout(new URL(DM_SANS_URL), FONT_TIMEOUT_MS),
  ]);

  const fonts: OgFont[] = [];
  if (dmMonoResult.ok)
    fonts.push({ name: 'DM Mono', data: dmMonoResult.data, style: 'normal', weight: 500 });
  if (dmSansResult.ok) {
    for (const weight of sansWeights) {
      fonts.push({ name: 'DM Sans', data: dmSansResult.data, style: 'normal', weight });
    }
  }
  return fonts;
}
