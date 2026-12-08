'use client';

import type { CSSProperties } from 'react';
import { useEffect } from 'react';

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

const FONT_STACK =
  '"DM Sans", system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const BODY_STYLE: CSSProperties = {
  margin: 0,
  minHeight: '100vh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '#F6F7F4',
  color: '#15201A',
  fontFamily: FONT_STACK,
  padding: '24px',
};

const EYEBROW_STYLE: CSSProperties = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  color: '#566055',
  margin: '0 0 10px',
};

const BUTTON_STYLE: CSSProperties = {
  appearance: 'none',
  border: 'none',
  borderRadius: 8,
  backgroundColor: '#0F766E',
  color: '#FFFFFF',
  fontFamily: FONT_STACK,
  fontSize: 14,
  fontWeight: 500,
  padding: '10px 18px',
  cursor: 'pointer',
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error('Global error boundary:', error);
  }, [error]);

  return (
    <html lang="en">
      <body style={BODY_STYLE}>
        <div style={{ maxWidth: 440, width: '100%' }}>
          <p style={EYEBROW_STYLE}>SimplyFPL</p>
          <h1 style={{ fontSize: 22, fontWeight: 600, margin: '0 0 10px' }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: 14, lineHeight: 1.5, color: '#566055', margin: '0 0 20px' }}>
            The app hit an unexpected error and couldn't load. This is on us — try again, and if it
            keeps happening, come back in a few minutes.
          </p>
          <button type="button" onClick={reset} style={BUTTON_STYLE}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
