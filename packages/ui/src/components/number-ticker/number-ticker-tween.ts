/**
 * The easing state behind NumberTicker, kept free of React so it can be tested.
 *
 * A tween eases from one number to another over a fixed duration. When the
 * target changes mid-flight, the next tween starts from the number on screen
 * at that moment. Starting from the previous target instead made the ticker
 * jump backwards on every update, and a value that changes faster than the
 * duration never got past its first figure.
 */

export interface TickerTween {
  from: number;
  to: number;
  startedAt: number;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

/** The rounded value a tween shows at `now`. */
export function tweenValueAt(tween: TickerTween, now: number, durationMs: number): number {
  const progress =
    durationMs > 0 ? Math.min(Math.max((now - tween.startedAt) / durationMs, 0), 1) : 1;
  return Math.round(tween.from + (tween.to - tween.from) * easeOutQuart(progress));
}

/** Whether a tween has reached its target by `now`. */
export function isTweenDone(tween: TickerTween, now: number, durationMs: number): boolean {
  return now - tween.startedAt >= durationMs;
}

/**
 * A tween towards `to` that starts from wherever `previous` is showing at
 * `now`. With no previous tween there is nothing to ease from, so the new
 * value shows at once.
 */
export function retargetTween(input: {
  previous: TickerTween | null;
  to: number;
  now: number;
  durationMs: number;
}): TickerTween {
  const { previous, to, now, durationMs } = input;
  const from = previous ? tweenValueAt(previous, now, durationMs) : to;
  return { from, to, startedAt: now };
}
