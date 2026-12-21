import type { CSSProperties } from 'react';

export type ArtworkName = 'ground' | 'frank-touchline' | 'frank-celebrates';

const COVER: CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
  objectFit: 'cover',
};

export function Artwork({ name }: { name: ArtworkName }) {
  const isStadium = name === 'ground';
  return (
    <img
      alt=""
      loading="lazy"
      decoding="async"
      src={`/touchline/${name}-small.webp`}
      style={{
        ...COVER,
        objectPosition: isStadium ? 'center 37%' : 'center 22%',
        opacity: isStadium ? 0.41 : 1,
        zIndex: isStadium ? -1 : undefined,
      }}
    />
  );
}

export const CONDENSED =
  'var(--font-touchline, Impact), Haettenschweiler, Arial Narrow, var(--font-dm-sans), sans-serif';
