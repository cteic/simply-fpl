import type { LiveLogEntry, LiveSquadEvent } from '@simplyfpl/types';

/**
 * Most entries the log keeps. A gameweek rarely gives one squad more than a few
 * dozen events, so this only guards against a runaway feed.
 */
export const GAMEWEEK_LOG_MAX = 200;

/**
 * Add newly detected events to the gameweek log: newest first, each occurrence
 * once, capped at `GAMEWEEK_LOG_MAX`.
 *
 * Unlike the alert queue, nothing here expires. The log is the running story of
 * the gameweek, so a goal stays in it after its alert has gone. Events from one
 * refresh keep the order `diffLiveSquadEvents` gave them, biggest swing first.
 *
 * Returns the same array when nothing new arrived, so nothing re-renders.
 */
export function appendToGameweekLog(
  log: LiveLogEntry[],
  incoming: LiveSquadEvent[],
  detectedAt: number
): LiveLogEntry[] {
  if (incoming.length === 0) return log;
  const seen = new Set(log.map((entry) => entry.event.id));
  const fresh = incoming
    .filter((event) => !seen.has(event.id))
    .map((event) => ({ event, detectedAt }));
  if (fresh.length === 0) return log;
  return [...fresh, ...log].slice(0, GAMEWEEK_LOG_MAX);
}
