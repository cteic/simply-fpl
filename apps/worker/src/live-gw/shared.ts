import type {
  FplBootstrapStatic,
  FplFixture,
  FplLiveElement,
  FplLiveGameweek,
} from '@simplyfpl/types';

export interface LiveGwEnv {
  FPL_BASE_URL: string;
  FPL_CACHE: KVNamespace;
  RECORDINGS_R2?: R2Bucket;
  LIVE_INTERNAL_SECRET?: string;
}

export interface LiveGwContext {
  state: DurableObjectState;
  env: LiveGwEnv;
}

export interface ReplayState {
  recordingId: string;
  speed: number;
  rowIndex: number;
  firstRowTsMs: number;
  replayStartMs: number;
}

interface DeltaMessage {
  type: 'delta';
  elements: FplLiveElement[];
  ts: number;
}

interface SnapshotMessage {
  type: 'snapshot';
  data: FplLiveGameweek;
  ts: number;
}

export const STORAGE_KEY_SNAPSHOT = 'snapshot';
export const STORAGE_KEY_GW = 'gw';
export const STORAGE_KEY_BACKOFF = 'backoffMs';
export const STORAGE_KEY_FINISHED = 'finished';
export const STORAGE_KEY_REPLAY = 'replay';
export const STORAGE_KEY_REPLAY_ROWS = 'replayRows';

export const BACKOFF_INITIAL_MS = 1_000;
export const BACKOFF_MAX_MS = 8_000;
export const KV_MIRROR_TTL_S = 60;
export const FIRST_ALARM_DELAY_MS = 100;
/**
 * Sockets one client address may hold open on a gameweek's DO. Without a cap a
 * single address could fill every slot. A client refused here falls back to
 * polling, so a large shared network still gets live data.
 */
export const MAX_CONNECTIONS_PER_IP = 50;

/** The hibernation tag that groups one client address's sockets, so they can be counted. */
export function clientIpTag(request: Request): string | null {
  const ip = request.headers.get('CF-Connecting-IP');
  return ip ? `ip:${ip}` : null;
}

export function isFplLiveGameweek(value: unknown): value is FplLiveGameweek {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { elements?: unknown };
  return Array.isArray(candidate.elements);
}

export function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.floor(seconds * 1000);
  }
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    const delta = dateMs - Date.now();
    return delta > 0 ? delta : 0;
  }
  return null;
}

export function isBootstrap(value: unknown): value is FplBootstrapStatic {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { events?: unknown };
  return Array.isArray(candidate.events);
}

export function isFixturesArray(value: unknown): value is FplFixture[] {
  return Array.isArray(value);
}

export async function readJsonFromKv<T>(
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

export function isAllowedOrigin(origin: string | null): boolean {
  return (
    !origin ||
    origin === 'http://localhost:3000' ||
    origin === 'https://simplyfpl.com' ||
    origin === 'https://www.simplyfpl.com' ||
    /^https:\/\/([a-z0-9-]+-)?simply-fpl\.[a-z0-9-]+\.workers\.dev$/.test(origin)
  );
}

export function sendSnapshot(
  server: WebSocket,
  data: FplLiveGameweek,
  failureMessage: string
): void {
  const message: SnapshotMessage = {
    type: 'snapshot',
    data,
    ts: Date.now(),
  };
  try {
    server.send(JSON.stringify(message));
  } catch (err) {
    console.warn(`${failureMessage}: ${String(err)}`);
  }
}

export function broadcastDelta(
  sockets: WebSocket[],
  changed: FplLiveElement[],
  logPrefix: string
): number {
  const message: DeltaMessage = {
    type: 'delta',
    elements: changed,
    ts: Date.now(),
  };
  const encoded = JSON.stringify(message);
  let broadcasted = 0;
  for (const ws of sockets) {
    try {
      ws.send(encoded);
      broadcasted += 1;
    } catch (err) {
      console.warn(`${logPrefix}: ws.send failed: ${String(err)}`);
    }
  }
  return broadcasted;
}
