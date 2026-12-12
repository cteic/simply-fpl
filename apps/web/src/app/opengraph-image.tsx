import type { CSSProperties } from 'react';

import { ImageResponse } from 'next/og';

import { loadOgFonts } from '@/lib/og-fonts';

export const dynamic = 'force-dynamic';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'SimplyFPL — Fastest live-rank companion for Fantasy Premier League';

const PAGE_STYLE: CSSProperties = {
  width: '100%',
  height: '100%',
  background: '#F6F7F4',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 32,
};

const WORDMARK_STYLE: CSSProperties = {
  display: 'flex',
  fontFamily: 'DM Mono',
  fontSize: 120,
  fontWeight: 500,
  letterSpacing: -3,
  lineHeight: 1,
};

const TAGLINE_STYLE: CSSProperties = {
  display: 'flex',
  fontFamily: 'DM Sans',
  fontSize: 28,
  fontWeight: 500,
  color: '#566055',
  letterSpacing: -0.4,
};

export default async function OpenGraphImage() {
  const fonts = await loadOgFonts([500]);

  return new ImageResponse(
    <div style={PAGE_STYLE}>
      <div style={WORDMARK_STYLE}>
        <span style={{ color: '#15201A' }}>simplyfpl</span>
        <span style={{ color: '#0F766E' }}>.</span>
        <span style={{ color: '#15201A' }}>com</span>
      </div>
      <div style={TAGLINE_STYLE}>Fastest live-rank companion for Fantasy Premier League</div>
    </div>,
    {
      ...size,
      ...(fonts.length > 0 ? { fonts } : {}),
    }
  );
}
