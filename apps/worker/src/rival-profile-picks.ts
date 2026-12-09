import { getCurrentSeasonYear } from '@simplyfpl/fpl-client';
import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryHistory,
  FplEntryHistoryRow,
  FplEntryPick,
} from '@simplyfpl/types';

import {
  fetchUpstream,
  isRecord,
  parseJson,
  passthroughSource,
  readCached,
  type Deps,
} from './rival-profile-cache';

const LIVE_PICKS_TTL_SECONDS = 120;
/** Upstream picks calls to send at once on a first build. */
const PICKS_BATCH_SIZE = 8;

/** What is kept of one gameweek's picks. Nothing here changes after the deadline. */
interface StoredPicks {
  active_chip: string | null;
  picks: FplEntryPick[];
}

type StoredPicksByEvent = Record<string, StoredPicks>;

function isPick(value: unknown): value is FplEntryPick {
  return (
    isRecord(value) &&
    typeof value['element'] === 'number' &&
    typeof value['position'] === 'number' &&
    typeof value['multiplier'] === 'number' &&
    typeof value['is_captain'] === 'boolean' &&
    typeof value['is_vice_captain'] === 'boolean'
  );
}

function isStoredPicks(value: unknown): value is StoredPicks {
  if (!isRecord(value)) return false;
  const chip = value['active_chip'];
  const picks = value['picks'];
  return (chip === null || typeof chip === 'string') && Array.isArray(picks) && picks.every(isPick);
}

function isStoredPicksByEvent(value: unknown): value is StoredPicksByEvent {
  return isRecord(value) && Object.values(value).every(isStoredPicks);
}

function toStoredPicks(value: StoredPicks): StoredPicks {
  return {
    active_chip: value.active_chip,
    picks: value.picks.map((pick) => ({
      element: pick.element,
      position: pick.position,
      multiplier: pick.multiplier,
      is_captain: pick.is_captain,
      is_vice_captain: pick.is_vice_captain,
    })),
  };
}

/**
 * Finished-gameweek picks never change, so they are stored with no expiry. The
 * key carries the season's start year, so a new season starts from empty.
 */
export function settledPicksKey(bootstrap: FplBootstrapStatic, entryId: number): string {
  const season = getCurrentSeasonYear(bootstrap) ?? 0;
  return `rival:picks:${season}:${entryId}`;
}

function settledEventIds(bootstrap: FplBootstrapStatic): Set<number> {
  return new Set(
    bootstrap.events
      .filter((event) => event.finished && event.data_checked === true)
      .map((event) => event.id)
  );
}

async function readStoredPicks(deps: Deps, key: string): Promise<StoredPicksByEvent> {
  const cached = await deps.env.FPL_CACHE.get(key);
  if (cached === null) return {};
  const parsed = parseJson(cached);
  return isStoredPicksByEvent(parsed) ? parsed : {};
}

interface PicksRequest {
  entryId: number;
  event: number;
  isSettled: boolean;
}

interface FetchedPicks {
  event: number;
  isSettled: boolean;
  picks: StoredPicks | null;
}

async function fetchPicks(deps: Deps, request: PicksRequest): Promise<FetchedPicks> {
  const path = `/entry/${request.entryId}/event/${request.event}/picks/`;
  if (!request.isSettled) {
    const live = await readCached(
      deps,
      passthroughSource(path, LIVE_PICKS_TTL_SECONDS, isStoredPicks)
    );
    return { ...request, picks: live ? toStoredPicks(live) : null };
  }
  const text = await fetchUpstream(deps, path);
  const parsed = text === null ? null : parseJson(text);
  return { ...request, picks: isStoredPicks(parsed) ? toStoredPicks(parsed) : null };
}

export interface PicksPlan {
  entryId: number;
  history: FplEntryHistory;
  bootstrap: FplBootstrapStatic;
}

/**
 * Picks for every gameweek the manager has played. Settled gameweeks come from
 * the permanent store and are fetched once. A gameweek that fails to load is
 * left out and tried again on the next request.
 */
export async function loadPicks(deps: Deps, plan: PicksPlan): Promise<StoredPicksByEvent> {
  const key = settledPicksKey(plan.bootstrap, plan.entryId);
  const settled = settledEventIds(plan.bootstrap);
  const stored = await readStoredPicks(deps, key);
  const result: StoredPicksByEvent = { ...stored };

  const missing = plan.history.current
    .map((row) => row.event)
    .filter((event) => stored[String(event)] === undefined)
    .map((event) => ({ entryId: plan.entryId, event, isSettled: settled.has(event) }));

  let hasNewSettled = false;
  for (let i = 0; i < missing.length; i += PICKS_BATCH_SIZE) {
    const batch = missing.slice(i, i + PICKS_BATCH_SIZE);
    const fetched = await Promise.all(batch.map((request) => fetchPicks(deps, request)));
    for (const { event, isSettled, picks } of fetched) {
      if (picks === null) continue;
      result[String(event)] = picks;
      if (isSettled) {
        stored[String(event)] = picks;
        hasNewSettled = true;
      }
    }
  }

  if (hasNewSettled) {
    deps.ctx.waitUntil(deps.env.FPL_CACHE.put(key, JSON.stringify(stored)).catch(() => undefined));
  }
  return result;
}

export function toSeasonPicks(
  picksByEvent: StoredPicksByEvent,
  rows: readonly FplEntryHistoryRow[]
): Record<number, FplEntryGameweekPicks> {
  const season: Record<number, FplEntryGameweekPicks> = {};
  for (const row of rows) {
    const stored = picksByEvent[String(row.event)];
    if (!stored) continue;
    season[row.event] = {
      active_chip: stored.active_chip,
      automatic_subs: [],
      entry_history: row,
      picks: stored.picks,
    };
  }
  return season;
}
