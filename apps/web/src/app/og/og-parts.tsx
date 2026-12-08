import type { CSSProperties } from 'react';

export const OG_COLORS = {
  bg: '#F6F7F4',
  surface: '#FFFFFF',
  border: '#E2E4DC',
  ink: '#15201A',
  mute: '#566055',
  accent: '#0F766E',
  accentBg: '#F0FAF9',
};

export const OG_PAGE_STYLE: CSSProperties = {
  width: '100%',
  height: '100%',
  background: OG_COLORS.bg,
  display: 'flex',
  flexDirection: 'column',
  padding: '80px 96px',
  justifyContent: 'space-between',
};

export function OgWordmark() {
  return (
    <div
      style={{
        display: 'flex',
        fontFamily: 'DM Mono',
        fontSize: 88,
        fontWeight: 500,
        letterSpacing: -2,
        lineHeight: 1,
      }}
    >
      <span style={{ color: OG_COLORS.ink }}>simplyfpl</span>
      <span style={{ color: OG_COLORS.accent }}>.</span>
      <span style={{ color: OG_COLORS.ink }}>com</span>
    </div>
  );
}

interface OgFooterProps {
  tagline: string;
}

export function OgFooter({ tagline }: OgFooterProps) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderTop: `1px solid ${OG_COLORS.border}`,
        paddingTop: 24,
      }}
    >
      <div
        style={{
          display: 'flex',
          fontFamily: 'DM Sans',
          fontSize: 22,
          fontWeight: 500,
          color: OG_COLORS.mute,
          letterSpacing: -0.2,
        }}
      >
        {tagline}
      </div>
      <div
        style={{
          display: 'flex',
          fontFamily: 'DM Mono',
          fontSize: 22,
          fontWeight: 500,
          color: OG_COLORS.mute,
          letterSpacing: -0.4,
        }}
      >
        simplyfpl.com
      </div>
    </div>
  );
}
