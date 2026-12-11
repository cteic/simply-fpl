import {
  buildRivalProfile,
  currentSquad,
  isFplEntryHistory,
  isFplEntryTransfers,
  predictCaptain,
} from '@simplyfpl/fpl-client';
import type {
  FplBootstrapStatic,
  FplEntryHistory,
  FplEntryHistoryRow,
  FplEntryTransfer,
  FplFixture,
  RivalProfileResponse,
  RivalSeasonData,
} from '@simplyfpl/types';

import {
  isRecord,
  passthroughSource,
  readCached,
  readCachedResult,
  type Deps,
  type ReadResult,
  type RivalProfileContext,
  type RivalProfileEnv,
} from './rival-profile-cache';
import { loadPicks, toSeasonPicks } from './rival-profile-picks';

export interface RivalProfileRequest {
  entryId: number;
  /** The viewing user's entry. Supplies `hitsWhenBehind`. */
  userEntryId?: number;
}

export interface RivalProfileResult {
  status: number;
  body: RivalProfileResponse | { error: string };
  cache: 'HIT' | 'MISS';
}

const BOOTSTRAP_TTL_SECONDS = 3600;
const ENTRY_TTL_SECONDS = 300;
const FIXTURES_TTL_SECONDS = 600;

function isBootstrapEvent(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value['id'] === 'number' &&
    typeof value['deadline_time'] === 'string' &&
    typeof value['is_next'] === 'boolean' &&
    typeof value['finished'] === 'boolean'
  );
}

function isBootstrapPlayer(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value['id'] === 'number' &&
    typeof value['team'] === 'number' &&
    typeof value['selected_by_percent'] === 'string' &&
    (value['chance_of_playing_next_round'] === null ||
      typeof value['chance_of_playing_next_round'] === 'number')
  );
}

function isBootstrap(value: unknown): value is FplBootstrapStatic {
  return (
    isRecord(value) &&
    Array.isArray(value['events']) &&
    value['events'].every(isBootstrapEvent) &&
    Array.isArray(value['elements']) &&
    value['elements'].every(isBootstrapPlayer)
  );
}

function isFixture(value: unknown): value is FplFixture {
  return (
    isRecord(value) && typeof value['team_h'] === 'number' && typeof value['team_a'] === 'number'
  );
}

function isFixtures(value: unknown): value is FplFixture[] {
  return Array.isArray(value) && value.every(isFixture);
}

async function readUserHistory(
  deps: Deps,
  userEntryId: number | undefined
): Promise<FplEntryHistoryRow[] | undefined> {
  if (userEntryId === undefined) return undefined;
  const history = await readCached(
    deps,
    passthroughSource(`/entry/${userEntryId}/history/`, ENTRY_TTL_SECONDS, isFplEntryHistory)
  );
  return history?.current;
}

async function readNextFixtures(
  deps: Deps,
  nextGw: number | null
): Promise<FplFixture[] | undefined> {
  if (nextGw === null) return undefined;
  const fixtures = await readCached(
    deps,
    passthroughSource(`/fixtures/?event=${nextGw}`, FIXTURES_TTL_SECONDS, isFixtures)
  );
  return fixtures ?? undefined;
}

interface EntryData {
  history: ReadResult<FplEntryHistory>;
  transfers: FplEntryTransfer[];
}

async function readEntry(deps: Deps, entryId: number): Promise<EntryData> {
  const [history, transfers] = await Promise.all([
    readCachedResult(
      deps,
      passthroughSource(`/entry/${entryId}/history/`, ENTRY_TTL_SECONDS, isFplEntryHistory)
    ),
    readCached(
      deps,
      passthroughSource(`/entry/${entryId}/transfers/`, ENTRY_TTL_SECONDS, isFplEntryTransfers)
    ),
  ]);
  return { history, transfers: transfers ?? [] };
}

/**
 * Build a rival's profile and next-captain call (RFC 008). Reads the full
 * bootstrap, because the slim one drops the injury flags, `ep_next` and chip
 * windows the profile needs. The maths lives in `@simplyfpl/fpl-client`.
 */
export async function handleRivalProfile(
  env: RivalProfileEnv,
  ctx: RivalProfileContext,
  { entryId, userEntryId }: RivalProfileRequest
): Promise<RivalProfileResult> {
  const deps: Deps = { env, ctx, upstream: { calls: 0 } };

  const bootstrap = await readCached(
    deps,
    passthroughSource('/bootstrap-static/', BOOTSTRAP_TTL_SECONDS, isBootstrap)
  );
  if (!bootstrap) {
    return { status: 502, body: { error: 'bootstrap fetch failed' }, cache: 'MISS' };
  }

  const entry = await readEntry(deps, entryId);
  if (entry.history.kind === 'missing') {
    return { status: 404, body: { error: 'entry not found' }, cache: 'MISS' };
  }
  if (entry.history.kind === 'failed') {
    return { status: 502, body: { error: 'entry history fetch failed' }, cache: 'MISS' };
  }
  const history = entry.history.value;
  const { transfers } = entry;

  const nextGw = bootstrap.events.find((event) => event.is_next)?.id ?? null;
  const [picksByEvent, userHistory, fixtures] = await Promise.all([
    loadPicks(deps, { entryId, history, bootstrap }),
    readUserHistory(deps, userEntryId),
    readNextFixtures(deps, nextGw),
  ]);

  const data: RivalSeasonData = {
    entryId,
    history,
    transfers,
    picksByEvent: toSeasonPicks(picksByEvent, history.current),
  };
  const profile = buildRivalProfile(data, bootstrap, userHistory ? { userHistory } : {});
  const squad = currentSquad(data).map((pick) => pick.element);
  const captainCall = predictCaptain(
    profile,
    squad,
    fixtures ? { bootstrap, fixtures } : { bootstrap }
  );

  return {
    status: 200,
    body: { entryId, gw: nextGw, profile, captainCall },
    cache: deps.upstream.calls === 0 ? 'HIT' : 'MISS',
  };
}
