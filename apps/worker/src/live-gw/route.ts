import { BOOTSTRAP_CACHE_KEY } from '../bootstrap';
import { findCurrentEvent } from '../cadence';
import type { Env } from '../env';
import { CORS_HEADERS, jsonResponse } from '../http';
import { enforceRateLimit, RATE_LIMITS } from '../rate-limit';
import { isValidRecordingId } from '../replay';
import { isInternalLiveRequest, parseGameweek, parseReplaySpeed } from './guard';
import { isBootstrap, readJsonFromKv } from './shared';

export interface LiveWsRequest {
  request: Request;
  env: Env;
  url: URL;
  clientIp: string;
}

/** Picks the DO name for a replay, or returns the 400 when the id or speed is not allowed. */
function replayDoName(url: URL, replay: string, gw: number): string | Response {
  const speed = parseReplaySpeed(url.searchParams.get('speed'));
  if (!isValidRecordingId(replay) || speed === null) {
    return jsonResponse({ error: 'Invalid ?replay= or ?speed=' }, 400);
  }
  return `replay:${replay}:${gw}:${speed}`;
}

/**
 * True when a public client may open a live socket for this gameweek: the
 * current event, or the one before it for a client that has not yet seen the
 * new gameweek start. With no bootstrap cached the current event is unknown
 * and the request goes through; the DO never marks another gameweek finished.
 */
async function isLiveGameweek(env: Env, gw: number): Promise<boolean> {
  const bootstrap = await readJsonFromKv(env.FPL_CACHE, BOOTSTRAP_CACHE_KEY, isBootstrap);
  const currentEvent = bootstrap ? findCurrentEvent(bootstrap.events) : undefined;
  if (!currentEvent) return true;
  return gw === currentEvent.id || gw === currentEvent.id - 1;
}

/** Picks the DO name for a gameweek, or returns the 400 when a public client may not open it. */
async function gameweekDoName(
  env: Env,
  gw: number,
  isCaptureTick: boolean
): Promise<string | Response> {
  if (!isCaptureTick && !(await isLiveGameweek(env, gw))) {
    return jsonResponse({ error: 'Gameweek is not live' }, 400);
  }
  return `gw:${gw}`;
}

/**
 * Checks a /live/ws request and returns the DO name it may reach, or the
 * response that refuses it. Every check runs before a DO is addressed.
 */
async function resolveLiveDoName({
  request,
  env,
  url,
  clientIp,
}: LiveWsRequest): Promise<string | Response> {
  const gw = parseGameweek(url.searchParams.get('gw'));
  if (gw === null) {
    return jsonResponse({ error: 'Missing or invalid ?gw=' }, 400);
  }

  const rateLimited = await enforceRateLimit(env, clientIp, RATE_LIMITS.liveWs);
  if (rateLimited) return rateLimited;

  const replay = url.searchParams.get('replay');
  const isCaptureTick = url.searchParams.has('capture-tick');
  if ((replay !== null || isCaptureTick) && !isInternalLiveRequest(request, env)) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  if (!isCaptureTick && request.headers.get('Upgrade') !== 'websocket') {
    return new Response('Expected Upgrade: websocket', { status: 426, headers: CORS_HEADERS });
  }

  return replay === null ? gameweekDoName(env, gw, isCaptureTick) : replayDoName(url, replay, gw);
}

export async function handleLiveWs(live: LiveWsRequest): Promise<Response> {
  const doName = await resolveLiveDoName(live);
  if (doName instanceof Response) return doName;
  const stub = live.env.LIVE_GW.get(live.env.LIVE_GW.idFromName(doName));
  return stub.fetch(live.request);
}
