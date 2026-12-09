import type { CSSProperties } from 'react';

import { ImageResponse } from 'next/og';

import { loadOgFonts } from '@/lib/og-fonts';

export const dynamic = 'force-dynamic';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'SimplyFPL vs livefpl.net — weekly speed comparison';

const PAGE_STYLE: CSSProperties = {
  width: '100%',
  height: '100%',
  background: '#0B4F49',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 28,
  padding: 80,
};

const TITLE_STYLE: CSSProperties = {
  display: 'flex',
  fontFamily: 'DM Sans',
  fontSize: 52,
  fontWeight: 700,
  color: '#FFFFFF',
  letterSpacing: -1.5,
  lineHeight: 1,
};

const DETAILS_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  width: '100%',
  maxWidth: 900,
};

const SUBTITLE_STYLE: CSSProperties = {
  display: 'flex',
  fontFamily: 'DM Sans',
  fontSize: 20,
  color: 'rgba(255,255,255,0.72)',
  letterSpacing: -0.3,
};

const FOOTNOTE_STYLE: CSSProperties = {
  display: 'flex',
  fontFamily: 'DM Sans',
  fontSize: 16,
  color: 'rgba(255,255,255,0.45)',
};

const URL_STYLE: CSSProperties = {
  display: 'flex',
  fontFamily: 'DM Mono',
  fontSize: 18,
  fontWeight: 500,
  color: '#5EEAD4',
  letterSpacing: -0.2,
};

export default async function VsLivefplOgImage() {
  const fonts = await loadOgFonts([700]);

  return new ImageResponse(
    <div style={PAGE_STYLE}>
      <div style={TITLE_STYLE}>SimplyFPL vs livefpl.net</div>
      <div style={DETAILS_STYLE}>
        <div style={SUBTITLE_STYLE}>
          Weekly speed comparison — time to first data, page weight, third-party requests
        </div>
        <div style={FOOTNOTE_STYLE}>Measured via headless Chrome every Monday at 06:00 UTC</div>
      </div>
      <div style={URL_STYLE}>simplyfpl.com/vs-livefpl</div>
    </div>,
    {
      ...size,
      ...(fonts.length > 0 ? { fonts } : {}),
    }
  );
}
