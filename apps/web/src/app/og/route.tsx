import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';

import { loadOgFonts } from '@/lib/og-fonts';

import { OG_SIZE } from './og-config';
import { OG_COLORS, OG_PAGE_STYLE, OgFooter, OgWordmark } from './og-parts';

export const dynamic = 'force-dynamic';

const SIZE = OG_SIZE;

function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

interface TeamRankProps {
  team: string;
  rank: string;
  gw: string;
}

function TeamRank({ team, rank, gw }: TeamRankProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div
        style={{
          display: 'flex',
          fontFamily: 'DM Sans',
          fontSize: 24,
          fontWeight: 500,
          color: OG_COLORS.mute,
          textTransform: 'uppercase',
          letterSpacing: 3,
        }}
      >
        {gw ? `Gameweek ${gw}` : 'Live rank'}
      </div>
      <div
        style={{
          display: 'flex',
          fontFamily: 'DM Sans',
          fontSize: 88,
          fontWeight: 700,
          color: OG_COLORS.ink,
          lineHeight: 1.05,
          letterSpacing: -2,
        }}
      >
        {team}
      </div>
      {rank ? (
        <div
          style={{
            display: 'flex',
            fontFamily: 'DM Mono',
            fontSize: 56,
            fontWeight: 500,
            color: OG_COLORS.accent,
            lineHeight: 1,
            letterSpacing: -1,
          }}
        >
          {rank}
        </div>
      ) : null}
    </div>
  );
}

function DefaultHeadline() {
  return (
    <div
      style={{
        display: 'flex',
        fontFamily: 'DM Sans',
        fontSize: 56,
        fontWeight: 500,
        color: OG_COLORS.ink,
        lineHeight: 1.15,
        letterSpacing: -1,
        maxWidth: 900,
      }}
    >
      Fastest live-rank companion for Fantasy Premier League
    </div>
  );
}

function readParam(request: NextRequest, name: string, max: number): string {
  return clip((request.nextUrl.searchParams.get(name) ?? '').trim(), max);
}

export async function GET(request: NextRequest) {
  const team = readParam(request, 'team', 40);
  const rank = readParam(request, 'rank', 16);
  const gw = readParam(request, 'gw', 8);
  const tagline = team
    ? 'Live FPL rank · simplyfpl.com'
    : 'Fastest live-rank companion for Fantasy Premier League';

  const fonts = await loadOgFonts([500, 700]);

  return new ImageResponse(
    <div style={OG_PAGE_STYLE}>
      <OgWordmark />

      {team ? <TeamRank team={team} rank={rank} gw={gw} /> : <DefaultHeadline />}

      <OgFooter tagline={tagline} />
    </div>,
    {
      ...SIZE,
      headers: { 'Cache-Control': 'public, max-age=600, s-maxage=3600' },
      ...(fonts.length > 0 ? { fonts } : {}),
    }
  );
}
