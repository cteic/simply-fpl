/**
 * The easing state behind NumberTicker, kept free of React so it can be tested.
 *
 * A tween eases from one number to another over a fixed duration. Other
 * figures beside the ticker (a post-subs line, a movement badge) jump straight
 * to each new value, so the ticker must never lag behind them for long. When a
 * new target arrives while the previous change is still settling, as in a
 * replay at 16x, the ticker snaps to it rather than chasing it. With reduced
 * motion it always snaps.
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
 * The tween towards `to`. It eases from the value on screen when the previous
 * change has settled. It snaps (from === to) when there is no previous tween,
 * when the previous change is still in flight, or when motion is reduced.
 */
export function nextTween(input: {
  previous: TickerTween | null;
  to: number;
  now: number;
  durationMs: number;
  isReducedMotion: boolean;
}): TickerTween {
  const { previous, to, now, durationMs, isReducedMotion } = input;
  const shouldSnap =
    previous === null || isReducedMotion || !isTweenDone(previous, now, durationMs);
  const from = shouldSnap ? to : tweenValueAt(previous, now, durationMs);
  return { from, to, startedAt: now };
}
