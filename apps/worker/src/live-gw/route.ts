import type { Env } from '../env';
import { CORS_HEADERS, jsonResponse } from '../http';
import { enforceRateLimit, LIVE_WS_RATE_LIMIT } from '../rate-limit';
import { isValidRecordingId } from '../replay';
import { isInternalLiveRequest, parseGameweek, parseReplaySpeed } from './guard';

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

  const rateLimited = await enforceRateLimit(env, clientIp, {
    limit: LIVE_WS_RATE_LIMIT,
    bucket: 'live-ws',
    failOpen: true,
  });
  if (rateLimited) return rateLimited;

  const replay = url.searchParams.get('replay');
  const isCaptureTick = url.searchParams.has('capture-tick');
  if ((replay !== null || isCaptureTick) && !isInternalLiveRequest(request, env)) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }

  if (!isCaptureTick && request.headers.get('Upgrade') !== 'websocket') {
    return new Response('Expected Upgrade: websocket', { status: 426, headers: CORS_HEADERS });
  }

  return replay === null ? `gw:${gw}` : replayDoName(url, replay, gw);
}

export async function handleLiveWs(live: LiveWsRequest): Promise<Response> {
  const doName = await resolveLiveDoName(live);
  if (doName instanceof Response) return doName;
  const stub = live.env.LIVE_GW.get(live.env.LIVE_GW.idFromName(doName));
  return stub.fetch(live.request);
}
