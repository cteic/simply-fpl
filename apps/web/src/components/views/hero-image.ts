/**
 * The hero photograph. `saved-entry-hint.ts` preloads it for first-time
 * visitors only, so the image tag and the preload must name the same sources.
 */
export const HERO_IMAGE = {
  src: '/touchline/frank-touchline-640.webp',
  srcSet: '/touchline/frank-touchline-640.webp 640w, /touchline/frank-touchline.webp 1000w',
  sizes: '(max-width: 960px) 100vw, 48vw',
};
