import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplLiveElement,
  FplLiveGameweek,
} from '@simplyfpl/types';

import type { Env } from '../index';
import { buildDeepLink } from './deep-links';
import { dispatchNotification } from './dispatch';
import {
  buildNotificationTitle,
  formatPlayerEventsBody,
  pickPrimaryEvent,
  type ElementNewEvents,
} from './player-events-format';

const STATS_DEDUP_TTL_S = 86400 * 2;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STARTING_XI_MAX_POSITION = 11;

interface StoredElementStats {
  goals: number;
  assists: number;
  red_cards: number;
}

interface ProUserWithEntry {
  user_id: string;
  fpl_entry_id: number;
}

function isBootstrap(v: unknown): v is FplBootstrapStatic {
  return !!v && typeof v === 'object' && Array.isArray((v as FplBootstrapStatic).events);
}

function isLiveGw(v: unknown): v is FplLiveGameweek {
  return !!v && typeof v === 'object' && Array.isArray((v as FplLiveGameweek).elements);
}

function isEntryPicks(v: unknown): v is FplEntryGameweekPicks {
  return !!v && typeof v === 'object' && Array.isArray((v as FplEntryGameweekPicks).picks);
}

function isStoredStats(v: unknown): v is Record<string, StoredElementStats> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

async function readKvJson<T>(
  cache: KVNamespace,
  key: string,
  guard: (v: unknown) => v is T
): Promise<T | null> {
  const raw = await cache.get(key, 'text');
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return guard(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchProUsersWithPlayerEventPref(env: Env): Promise<ProUserWithEntry[]> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE) return [];

  const headers = {
    apikey: env.SUPABASE_SERVICE_ROLE,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE}`,
  };

  const prefsRes = await fetch(
    `${env.SUPABASE_URL}/rest/v1/notification_prefs?select=user_id&or=(goal_scored.eq.true,assist.eq.true,red_card.eq.true)`,
    { headers }
  );
  if (!prefsRes.ok) return [];

  const prefs: { user_id: string }[] = await prefsRes.json();
  if (prefs.length === 0) return [];

  const ids = prefs.map((p) => p.user_id).join(',');
  const profilesRes = await fetch(
    `${env.SUPABASE_URL}/rest/v1/profiles?select=id,fpl_entry_id,tier&id=in.(${ids})&tier=in.(pro,ultimate)`,
    { headers }
  );
  if (!profilesRes.ok) return [];

  const profiles: { id: string; fpl_entry_id: number | null; tier: string }[] =
    await profilesRes.json();

  return profiles
    .filter((p) => p.fpl_entry_id !== null)
    .map((p) => ({ user_id: p.id, fpl_entry_id: p.fpl_entry_id as number }));
}

interface PlayerEventPrefs {
  goal_scored: boolean;
  assist: boolean;
  red_card: boolean;
  quiet_hours_start: number | null;
  quiet_hours_end: number | null;
}

async function fetchUserPrefs(env: Env, userId: string): Promise<PlayerEventPrefs | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE) return null;

  const headers = {
    apikey: env.SUPABASE_SERVICE_ROLE,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE}`,
  };

  const res = await fetch(
    `${env.SUPABASE_URL}/rest/v1/notification_prefs?select=goal_scored,assist,red_card,quiet_hours_start,quiet_hours_end&user_id=eq.${userId}`,
    { headers }
  );
  if (!res.ok) return null;

  const rows: PlayerEventPrefs[] = await res.json();

  return rows[0] ?? null;
}

function isInQuietHours(utcHour: number, start: number | null, end: number | null): boolean {
  if (start === null || end === null) return false;
  if (start <= end) return utcHour >= start && utcHour < end;
  return utcHour >= start || utcHour < end;
}

interface ElementDiff {
  newGoals: number;
  newAssists: number;
  redCard: boolean;
}

export function detectElementNewEvents(
  prevStats: StoredElementStats | null,
  current: StoredElementStats
): ElementDiff {
  if (!prevStats) return { newGoals: 0, newAssists: 0, redCard: false };
  return {
    newGoals: Math.max(0, current.goals - prevStats.goals),
    newAssists: Math.max(0, current.assists - prevStats.assists),
    redCard: current.red_cards > prevStats.red_cards,
  };
}

function hasAnyEvent(diff: ElementDiff): boolean {
  return diff.newGoals > 0 || diff.newAssists > 0 || diff.redCard;
}

function toStoredStats(el: FplLiveElement): StoredElementStats {
  return {
    goals: el.stats.goals_scored,
    assists: el.stats.assists,
    red_cards: el.stats.red_cards,
  };
}

function findElementsWithNewEvents(
  liveGw: FplLiveGameweek,
  prevStatsMap: Record<string, StoredElementStats> | null
): Map<number, ElementDiff> {
  const elementsWithNewEvents = new Map<number, ElementDiff>();

  for (const el of liveGw.elements) {
    const prev = prevStatsMap ? (prevStatsMap[String(el.id)] ?? null) : null;
    const diff = detectElementNewEvents(prev, toStoredStats(el));
    if (hasAnyEvent(diff)) {
      elementsWithNewEvents.set(el.id, diff);
    }
  }
  return elementsWithNewEvents;
}

interface PlayerEventsRun {
  bootstrap: FplBootstrapStatic;
  eventId: number;
  liveByElement: Map<number, FplLiveElement>;
  elementsWithNewEvents: Map<number, ElementDiff>;
  nowUtcHour: number;
}

type EntryPick = FplEntryGameweekPicks['picks'][number];

function buildUserEvent(
  pick: EntryPick,
  prefs: PlayerEventPrefs,
  run: PlayerEventsRun
): ElementNewEvents | null {
  const diff = run.elementsWithNewEvents.get(pick.element);
  if (!diff) return null;

  const playerEl = run.bootstrap.elements.find((e) => e.id === pick.element);
  const playerName = playerEl ? playerEl.web_name : `Player ${pick.element}`;
  const liveEl = run.liveByElement.get(pick.element);
  const livePoints = liveEl ? liveEl.stats.total_points * pick.multiplier : 0;

  const filteredDiff = {
    newGoals: prefs.goal_scored ? diff.newGoals : 0,
    newAssists: prefs.assist ? diff.newAssists : 0,
    redCard: prefs.red_card ? diff.redCard : false,
  };

  if (!hasAnyEvent(filteredDiff)) {
    return null;
  }

  return {
    elementId: pick.element,
    playerName,
    isCaptain: pick.is_captain,
    captainMultiplier: pick.multiplier,
    livePoints,
    ...filteredDiff,
  };
}

function collectUserEvents(
  picks: FplEntryGameweekPicks,
  prefs: PlayerEventPrefs,
  run: PlayerEventsRun
): ElementNewEvents[] {
  const startingXi = picks.picks.filter((p) => p.position <= STARTING_XI_MAX_POSITION);

  const userEvents: ElementNewEvents[] = [];

  for (const pick of startingXi) {
    const userEvent = buildUserEvent(pick, prefs, run);
    if (userEvent) userEvents.push(userEvent);
  }
  return userEvents;
}

async function notifyUserOfEvents(
  env: Env,
  user: ProUserWithEntry,
  run: PlayerEventsRun
): Promise<void> {
  const prefs = await fetchUserPrefs(env, user.user_id);
  if (!prefs) return;

  if (isInQuietHours(run.nowUtcHour, prefs.quiet_hours_start, prefs.quiet_hours_end)) return;

  const picks = await readKvJson(
    env.FPL_CACHE,
    `fpl:/entry/${user.fpl_entry_id}/event/${run.eventId}/picks/`,
    isEntryPicks
  );
  if (!picks) return;

  const userEvents = collectUserEvents(picks, prefs, run);

  if (userEvents.length === 0) return;

  const primaryEvent = pickPrimaryEvent(userEvents);

  await dispatchNotification(env, {
    event: primaryEvent,
    userIds: [user.user_id],
    payload: {
      type: primaryEvent,
      title: buildNotificationTitle(userEvents),
      body: formatPlayerEventsBody(userEvents),
      url: buildDeepLink('goal_scored', { entryId: String(user.fpl_entry_id) }),
      tag: `player-events:${user.user_id}:gw${run.eventId}:tick${Date.now()}`,
    },
  });
}

export async function runPlayerEventsCheck(env: Env): Promise<void> {
  const bootstrap = await readKvJson(env.FPL_CACHE, 'fpl:/bootstrap-static/', isBootstrap);
  if (!bootstrap) return;

  const currentEvent = bootstrap.events.find((e) => e.is_current);
  if (!currentEvent || currentEvent.finished) return;

  const liveGw = await readKvJson(env.FPL_CACHE, `fpl:/event/${currentEvent.id}/live/`, isLiveGw);
  if (!liveGw) return;

  const statsKey = `notify:pstats:gw${currentEvent.id}`;
  const prevStatsMap = await readKvJson(env.FPL_CACHE, statsKey, isStoredStats);

  const liveByElement = new Map(liveGw.elements.map((el) => [el.id, el]));

  const currentStatsMap: Record<string, StoredElementStats> = {};
  for (const el of liveGw.elements) {
    currentStatsMap[String(el.id)] = toStoredStats(el);
  }

  const elementsWithNewEvents = findElementsWithNewEvents(liveGw, prevStatsMap);

  await env.FPL_CACHE.put(statsKey, JSON.stringify(currentStatsMap), {
    expirationTtl: STATS_DEDUP_TTL_S,
  });

  if (elementsWithNewEvents.size === 0) return;

  const users = (await fetchProUsersWithPlayerEventPref(env)).filter((u) =>
    UUID_RE.test(u.user_id)
  );
  if (users.length === 0) return;

  const nowUtcHour = new Date().getUTCHours();

  const run: PlayerEventsRun = {
    bootstrap,
    eventId: currentEvent.id,
    liveByElement,
    elementsWithNewEvents,
    nowUtcHour,
  };
  for (const user of users) {
    await notifyUserOfEvents(env, user, run);
  }
}
