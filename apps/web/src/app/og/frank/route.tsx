import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';

import { loadOgFonts } from '@/lib/og-fonts';

import { OG_SIZE } from '../og-config';
import { OG_COLORS, OG_PAGE_STYLE, OgFooter, OgWordmark } from '../og-parts';

export const dynamic = 'force-dynamic';

const SIZE = OG_SIZE;

function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

function FrankBadge() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <div
        style={{
          display: 'flex',
          background: OG_COLORS.accentBg,
          border: `2px solid ${OG_COLORS.accent}`,
          borderRadius: 8,
          padding: '6px 16px',
        }}
      >
        <span
          style={{
            fontFamily: 'DM Sans',
            fontSize: 22,
            fontWeight: 700,
            color: OG_COLORS.accent,
            letterSpacing: 1,
            textTransform: 'uppercase',
          }}
        >
          Frank says
        </span>
      </div>
    </div>
  );
}

interface VerdictProps {
  verdict: string;
}

function Verdict({ verdict }: VerdictProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <FrankBadge />
      <div
        style={{
          display: 'flex',
          fontFamily: 'DM Sans',
          fontSize: verdict.length > 80 ? 52 : 64,
          fontWeight: 700,
          color: OG_COLORS.ink,
          lineHeight: 1.15,
          letterSpacing: -1.5,
          maxWidth: 1000,
        }}
      >
        {verdict || 'Your personalised FPL verdict'}
      </div>
    </div>
  );
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const verdict = clip((params.get('verdict') ?? '').trim(), 160);

  const fonts = await loadOgFonts([500, 700]);

  return new ImageResponse(
    <div style={OG_PAGE_STYLE}>
      <OgWordmark />

      <Verdict verdict={verdict} />

      <OgFooter tagline="AI FPL coach · simplyfpl.com" />
    </div>,
    {
      ...SIZE,
      headers: { 'Cache-Control': 'public, max-age=600, s-maxage=3600' },
      ...(fonts.length > 0 ? { fonts } : {}),
    }
  );
}
