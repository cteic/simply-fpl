import type { CaptainCall, RivalProfile, RivalProfileResponse, Tier } from '@simplyfpl/types';

/** What a tier may see of one rival's dossier (RFC 008 section 6). */
export interface RivalDossierAccess {
  tier: Tier;
  canViewCaptainCall: boolean;
  canViewProfile: boolean;
  /** Frank's cover-or-attack plan. */
  canViewPlan: boolean;
  /** The tier that unlocks more. Null on the top tier. */
  upgradeTo: Tier | null;
}

export interface RivalDossierAccessInput {
  tier: Tier;
  rivalEntryId: number;
  /**
   * The one rival a free user has opened this gameweek. Null when they have
   * not opened one yet.
   */
  teaserEntryId: number | null;
}

/**
 * Free sees the captain call for one rival a gameweek. Pro sees the call and
 * the full profile for every rival. Ultimate adds Frank's plan.
 */
export function resolveRivalDossierAccess({
  tier,
  rivalEntryId,
  teaserEntryId,
}: RivalDossierAccessInput): RivalDossierAccess {
  if (tier === 'ultimate') {
    return {
      tier,
      canViewCaptainCall: true,
      canViewProfile: true,
      canViewPlan: true,
      upgradeTo: null,
    };
  }
  if (tier === 'pro') {
    return {
      tier,
      canViewCaptainCall: true,
      canViewProfile: true,
      canViewPlan: false,
      upgradeTo: 'ultimate',
    };
  }
  return {
    tier,
    canViewCaptainCall: teaserEntryId === null || teaserEntryId === rivalEntryId,
    canViewProfile: false,
    canViewPlan: false,
    upgradeTo: 'pro',
  };
}

/** A dossier with everything the viewer's tier does not cover removed. */
export interface RivalDossier {
  entryId: number;
  /** Gameweek the captain call is for. */
  gw: number | null;
  captainCall: CaptainCall | null;
  profile: RivalProfile | null;
  access: RivalDossierAccess;
}

export function gateRivalDossier(
  response: RivalProfileResponse,
  access: RivalDossierAccess
): RivalDossier {
  return {
    entryId: response.entryId,
    gw: response.gw,
    captainCall: access.canViewCaptainCall ? response.captainCall : null,
    profile: access.canViewProfile ? response.profile : null,
    access,
  };
}

export interface TeaserStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface TeaserKey {
  userId: string | null;
  gw: number;
  /** Season start year. Defaults to the current season. */
  season?: number;
}

interface StoredTeaser {
  gw: number;
  season: number;
  entryId: number;
}

/** FPL seasons start in August, so January to July belong to the year before. */
export function currentSeasonStartYear(now: Date = new Date()): number {
  return now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

function teaserStorageKey(userId: string | null): string {
  return `simplyfpl:rivalDossierTeaser:${userId ?? 'anon'}`;
}

// React Native has no `localStorage`, and browsers throw when storage is blocked.
function getTeaserStorage(): TeaserStorage | null {
  try {
    const storage: unknown = globalThis.localStorage;
    if (typeof storage !== 'object' || storage === null) return null;
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function isStoredTeaser(value: unknown): value is StoredTeaser {
  if (typeof value !== 'object' || value === null) return false;
  const candidate: { gw?: unknown; season?: unknown; entryId?: unknown } = value;
  return (
    typeof candidate.gw === 'number' &&
    typeof candidate.season === 'number' &&
    typeof candidate.entryId === 'number'
  );
}

// Holds the slot when storage is missing, blocked or cannot be written, so
// every row in this page view still sees the first rival. It does not outlive
// a reload.
const memoryTeasers = new Map<string, StoredTeaser>();

/** Forget slots held in memory. For tests. */
export function resetTeaserMemory(): void {
  memoryTeasers.clear();
}

function readFromStorage(storageKey: string, storage: TeaserStorage | null): StoredTeaser | null {
  try {
    const raw = storage?.getItem(storageKey) ?? null;
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return isStoredTeaser(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * The rival a free user has already opened in `gw` of this season, or null.
 * Storage is read first. The in-memory slot answers when storage has none for
 * this gameweek and season, which covers a write that failed after a read that
 * worked. A slot read from storage is copied to memory, so it still holds if
 * storage is blocked later in the page view.
 */
export function readTeaserRival(
  { userId, gw, season = currentSeasonStartYear() }: TeaserKey,
  storage: TeaserStorage | null = getTeaserStorage()
): number | null {
  const storageKey = teaserStorageKey(userId);
  const fromStorage = readFromStorage(storageKey, storage);
  const isCurrent = (teaser: StoredTeaser | null | undefined): teaser is StoredTeaser =>
    teaser?.gw === gw && teaser.season === season;
  if (isCurrent(fromStorage)) {
    memoryTeasers.set(storageKey, fromStorage);
    return fromStorage.entryId;
  }
  const inMemory = memoryTeasers.get(storageKey);
  return isCurrent(inMemory) ? inMemory.entryId : null;
}

/**
 * Record `rivalEntryId` as this gameweek's free dossier unless one is already
 * recorded. Returns the rival that holds the slot. A new gameweek or season
 * frees it. The claim is kept in memory as well as storage.
 */
export function claimTeaserRival(
  key: TeaserKey & { rivalEntryId: number },
  storage: TeaserStorage | null = getTeaserStorage()
): number {
  const existing = readTeaserRival(key, storage);
  if (existing !== null) return existing;
  const storageKey = teaserStorageKey(key.userId);
  const stored: StoredTeaser = {
    gw: key.gw,
    season: key.season ?? currentSeasonStartYear(),
    entryId: key.rivalEntryId,
  };
  memoryTeasers.set(storageKey, stored);
  try {
    storage?.setItem(storageKey, JSON.stringify(stored));
  } catch {
    // quota or blocked storage: the memory slot above still limits this page view
  }
  return key.rivalEntryId;
}
