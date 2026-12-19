'use client';

import { useEffect, useRef, useState } from 'react';

import { Text } from 'tamagui';
import type { TextProps } from 'tamagui';

import { useReducedMotion } from '../../hooks/use-reduced-motion';
import { isTweenDone, nextTween, tweenValueAt } from './number-ticker-tween';
import type { TickerTween } from './number-ticker-tween';

/**
 * NumberTicker
 * ------------
 * Eases a number to its new value when it CHANGES (e.g. a live rank update),
 * counting from the previous value rather than from zero. On first render it
 * shows the value immediately — no count-up from zero — which keeps it honest
 * on load and deterministic for snapshot tests. Pass a `format` to control how
 * the number is rendered (e.g. `toLocaleString`). Renders `placeholder` for
 * null. Eased over `durationMs` (kept ≤ 1.2s per the design system).
 *
 * A change that arrives while the previous one is still easing snaps straight
 * to the new value, so the ticker never lags the figures beside it. Reduced
 * motion snaps every change.
 */

interface NumberTickerProps extends Omit<TextProps, 'children'> {
  value: number | null;
  format?: (value: number) => string;
  durationMs?: number;
  placeholder?: string;
}

export function NumberTicker({
  value,
  format = (n) => String(n),
  durationMs = 400,
  placeholder = '—',
  ...textProps
}: NumberTickerProps) {
  const [display, setDisplay] = useState<number | null>(value);
  const tweenRef = useRef<TickerTween | null>(
    value === null ? null : { from: value, to: value, startedAt: 0 }
  );
  const rafRef = useRef<number | null>(null);
  const isReducedMotion = useReducedMotion();

  useEffect(() => {
    if (value === null) {
      setDisplay(null);
      tweenRef.current = null;
      return undefined;
    }

    const previous = tweenRef.current;
    if (previous === null) {
      tweenRef.current = { from: value, to: value, startedAt: 0 };
      setDisplay(value);
      return undefined;
    }

    const now = performance.now();
    if (previous.to === value && isTweenDone(previous, now, durationMs)) {
      setDisplay(value);
      return undefined;
    }

    const tween = nextTween({ previous, to: value, now, durationMs, isReducedMotion });
    tweenRef.current = tween;
    if (tween.from === tween.to) {
      setDisplay(value);
      return undefined;
    }

    function step(now: number): void {
      setDisplay(tweenValueAt(tween, now, durationMs));
      if (!isTweenDone(tween, now, durationMs)) {
        rafRef.current = requestAnimationFrame(step);
      }
    }

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [value, durationMs, isReducedMotion]);

  return <Text {...textProps}>{display === null ? placeholder : format(display)}</Text>;
}
