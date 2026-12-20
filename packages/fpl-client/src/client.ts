import type {
  FplBootstrapStatic,
  FplEntry,
  FplEntryGameweekPicks,
  FplEntryHistory,
  FplEntrySnapshot,
  FplEntryTransfer,
  FplFixture,
  FplLeague,
  FplLiveGameweek,
  RankCurve,
  RivalProfileResponse,
} from '@simplyfpl/types';

import { isFplEntryHistory, isFplEntryTransfers } from './entry-guards';
import { isRivalProfileResponse } from './rival-guards';

// In production this points to your Cloudflare Worker
// In development it can proxy directly or use a local wrangler dev server
const DEFAULT_BASE_URL =
  process.env['NEXT_PUBLIC_API_URL'] ??
  process.env['EXPO_PUBLIC_API_URL'] ??
  'http://localhost:8787';

export interface FplClientConfig {
  baseUrl?: string;
}

function assertShape<T>(body: unknown, path: string, guard: (value: unknown) => value is T): T {
  if (!guard(body)) {
    throw new Error(`FPL API error: unexpected response shape: ${path}`);
  }
  return body;
}

export interface EntryPicksOptions {
  /**
   * Read the worker's warmed copy for a live gameweek. Picks, captaincy, chip
   * and transfer cost are exact; entry_history points and rank may lag.
   */
  fixed?: boolean;
}

function entryPicksPath(entryId: number, eventId: number, { fixed }: EntryPicksOptions): string {
  const path = `/fpl/entry/${entryId}/event/${eventId}/picks/`;
  return fixed === true ? `${path}?fixed=1` : path;
}

export function createFplClient(config: FplClientConfig = {}) {
  const baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;

  async function get<T>(path: string): Promise<T> {
    const res = await fetch(`${baseUrl}${path}`);
    if (!res.ok) {
      throw new Error(`FPL API error: ${res.status} ${res.statusText} — ${path}`);
    }
    return res.json() as Promise<T>;
  }

  async function getValidated<T>(path: string, guard: (value: unknown) => value is T): Promise<T> {
    return assertShape(await get<unknown>(path), path, guard);
  }

  return {
    getBootstrapStatic(): Promise<FplBootstrapStatic> {
      return get<FplBootstrapStatic>('/fpl/bootstrap-static-slim');
    },

    getLiveGameweek(eventId: number): Promise<FplLiveGameweek> {
      return get<FplLiveGameweek>(`/fpl/event/${eventId}/live/`);
    },

    getEntry(entryId: number): Promise<FplEntry> {
      return get<FplEntry>(`/fpl/entry/${entryId}/`);
    },

    /** Settled gameweek-by-gameweek history, past seasons and chips played. */
    getEntryHistory(entryId: number): Promise<FplEntryHistory> {
      return getValidated(`/fpl/entry/${entryId}/history/`, isFplEntryHistory);
    },

    /** Every transfer the manager has made this season, newest first. */
    getEntryTransfers(entryId: number): Promise<FplEntryTransfer[]> {
      return getValidated(`/fpl/entry/${entryId}/transfers/`, isFplEntryTransfers);
    },

    /**
     * A rival's habit profile and predicted next captain. `userEntryId` is the
     * viewer's own entry, which the hits-when-behind figure is measured against.
     */
    getRivalProfile(entryId: number, userEntryId?: number): Promise<RivalProfileResponse> {
      const query = userEntryId === undefined ? '' : `?user=${userEntryId}`;
      return getValidated(`/rival-profile/${entryId}${query}`, isRivalProfileResponse);
    },

    getEntryPicks(entryId: number, eventId: number, options: EntryPicksOptions = {}) {
      return get<FplEntryGameweekPicks>(entryPicksPath(entryId, eventId, options));
    },

    getEntrySnapshot(entryId: number): Promise<FplEntrySnapshot> {
      return get<FplEntrySnapshot>(`/snapshot/entry/${entryId}`);
    },

    getClassicLeague(leagueId: number, page = 1): Promise<FplLeague> {
      return get<FplLeague>(`/fpl/leagues/${leagueId}/summary?page=${page}`);
    },

    /**
     * FPL's own points-to-rank curve for the latest settled gameweek. Settled
     * data, so it only changes when a gameweek is checked.
     */
    getRankCurve(): Promise<RankCurve> {
      return get<RankCurve>('/fpl/rank-curve');
    },

    getFixtures(eventId?: number): Promise<FplFixture[]> {
      const path = eventId ? `/fpl/fixtures-slim?event=${eventId}` : `/fpl/fixtures-slim`;
      return get<FplFixture[]>(path);
    },
  };
}

// Default singleton — apps can override baseUrl if needed
export const fplClient = createFplClient();
