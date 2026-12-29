/**
 * Parameter and caller checks for the /live/ws route and the LiveGwDO.
 *
 * Public callers may only open a live socket for a season gameweek. The
 * scheduled capture tick and recording replay are internal: the caller must
 * send LIVE_INTERNAL_SECRET in the X-Live-Internal-Secret header.
 */

export const LIVE_INTERNAL_SECRET_HEADER = 'X-Live-Internal-Secret';

export const MIN_GAMEWEEK = 1;
export const MAX_GAMEWEEK = 38;

/** Replay speeds a caller may ask for. Each one is a separate DO, so keep it small. */
export const REPLAY_SPEEDS: readonly string[] = ['1', '2', '5', '10', '30', '60', '600'];
const DEFAULT_REPLAY_SPEED = '1';

export interface LiveInternalEnv {
  LIVE_INTERNAL_SECRET?: string;
}

/**
 * Parses a gameweek written as a plain integer from 1 to 38. Leading zeros are
 * refused, so "1" and "01" cannot name two different DOs.
 */
export function parseGameweek(raw: string | null): number | null {
  if (raw === null || !/^[1-9]\d?$/.test(raw)) return null;
  const gw = Number(raw);
  return gw >= MIN_GAMEWEEK && gw <= MAX_GAMEWEEK ? gw : null;
}

/** Returns the replay speed as written, or null when it is not an allowed value. */
export function parseReplaySpeed(raw: string | null): string | null {
  if (raw === null) return DEFAULT_REPLAY_SPEED;
  return REPLAY_SPEEDS.includes(raw) ? raw : null;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < left.length; i++) {
    diff |= (left[i] ?? 0) ^ (right[i % Math.max(right.length, 1)] ?? 0);
  }
  return diff === 0;
}

/**
 * True when the request carries the internal secret. Fails closed: with no
 * secret configured, nothing counts as internal.
 */
export function isInternalLiveRequest(request: Request, env: LiveInternalEnv): boolean {
  const expected = env.LIVE_INTERNAL_SECRET;
  if (!expected) return false;
  const supplied = request.headers.get(LIVE_INTERNAL_SECRET_HEADER);
  if (supplied === null) return false;
  return constantTimeEqual(supplied, expected);
}
