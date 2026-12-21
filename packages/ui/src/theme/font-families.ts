/**
 * Font family stacks for the web, where the browser falls back through the
 * list until one loads.
 */
export const FONT_FAMILIES = {
  body: 'var(--font-dm-sans, DM Sans), -apple-system, BlinkMacSystemFont, sans-serif',
  mono: 'var(--font-dm-mono, DM Mono), ui-monospace, SFMono-Regular, monospace',
} as const;
