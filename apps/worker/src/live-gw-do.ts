import type { FplEvent, FplFixture, FplLiveGameweek } from '@simplyfpl/types';

import {
  CADENCE_IDLE_MS,
  findCurrentEvent,
  isGameweekFinishedAndBonusLocked,
  pickCadenceMs,
} from './cadence';
import { captureSnapshotToR2 } from './gw38-capture';
import { isInternalLiveRequest, parseGameweek } from './live-gw/guard';
import { connectReplay, runReplayAlarm } from './live-gw/replay';
import {
  BACKOFF_INITIAL_MS,
  BACKOFF_MAX_MS,
  broadcastDelta,
  clientIpTag,
  FIRST_ALARM_DELAY_MS,
  isAllowedOrigin,
  isBootstrap,
  isFixturesArray,
  isFplLiveGameweek,
  KV_MIRROR_TTL_S,
  MAX_CONNECTIONS_PER_IP,
  parseRetryAfterMs,
  readJsonFromKv,
  sendSnapshot,
  STORAGE_KEY_BACKOFF,
  STORAGE_KEY_FINISHED,
  STORAGE_KEY_GW,
  STORAGE_KEY_REPLAY,
  STORAGE_KEY_SNAPSHOT,
  type LiveGwContext,
  type LiveGwEnv,
  type ReplayState,
} from './live-gw/shared';
import { diffLiveSnapshots } from './snapshot-diff';

interface PublishResult {
  broadcasted: number;
  kvMirror: 'ok' | 'fail';
}

export class LiveGwDO {
  private state: DurableObjectState;
  private env: LiveGwEnv;

  constructor(state: DurableObjectState, env: LiveGwEnv) {
    this.state = state;
    this.env = env;
  }

  private get context(): LiveGwContext {
    return { state: this.state, env: this.env };
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const gw = url.searchParams.get('gw') ?? 'unknown';

    if (url.searchParams.has('capture-tick')) {
      if (!isInternalLiveRequest(request, this.env)) {
        return new Response('Forbidden', { status: 403 });
      }
      return this.handleCaptureTick(gw);
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected Upgrade: websocket', { status: 426 });
    }

    if (!isAllowedOrigin(request.headers.get('Origin'))) {
      return new Response('Origin not allowed', { status: 403 });
    }

    const ipTag = clientIpTag(request);
    const atCapacity = this.capacityRefusal(ipTag);
    if (atCapacity) return atCapacity;

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.state.acceptWebSocket(server, ipTag === null ? [] : [ipTag]);
    const connected = this.state.getWebSockets().length;
    console.warn(`LiveGwDO[gw:${gw}]: ws accepted (connected=${connected})`);

    const replayId = url.searchParams.get('replay');
    if (replayId !== null) {
      await connectReplay(this.context, server, {
        gw,
        rawRecordingId: replayId,
        rawSpeed: url.searchParams.get('speed'),
      });
      return new Response(null, { status: 101, webSocket: client });
    }

    await this.handleLiveConnect(server, gw);

    return new Response(null, { status: 101, webSocket: client });
  }

  private capacityRefusal(ipTag: string | null): Response | null {
    const MAX_CONNECTIONS = 5000;
    if (this.state.getWebSockets().length >= MAX_CONNECTIONS) {
      return new Response('At capacity', { status: 503 });
    }
    if (ipTag !== null && this.state.getWebSockets(ipTag).length >= MAX_CONNECTIONS_PER_IP) {
      return new Response('Too many connections from this address', { status: 429 });
    }
    return null;
  }

  private async handleLiveConnect(server: WebSocket, gw: string): Promise<void> {
    const gwNumber = Number(gw);
    if (Number.isFinite(gwNumber)) {
      await this.state.storage.put(STORAGE_KEY_GW, gwNumber);
    }

    const snapshot = await this.state.storage.get<FplLiveGameweek>(STORAGE_KEY_SNAPSHOT);
    if (snapshot) {
      sendSnapshot(server, snapshot, `LiveGwDO[gw:${gw}]: failed to send initial snapshot`);
    }

    const existingAlarm = await this.state.storage.getAlarm();
    if (existingAlarm === null) {
      await this.state.storage.setAlarm(Date.now() + FIRST_ALARM_DELAY_MS);
    }
  }

  async webSocketMessage(_ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const size = typeof message === 'string' ? message.length : message.byteLength;
    console.warn(`LiveGwDO: ws message (${size} bytes)`);
  }

  async webSocketClose(_ws: WebSocket, code: number, reason: string): Promise<void> {
    const gw = await this.state.storage.get<number>(STORAGE_KEY_GW);
    const sockets = this.state.getWebSockets();
    const connected = Math.max(0, sockets.length - 1);
    const gwLabel = typeof gw === 'number' ? gw : 'unknown';
    console.warn(
      `LiveGwDO: event=ws_close gw=${gwLabel} connected=${connected} code=${code} reason=${reason}`
    );
  }

  async alarm(): Promise<void> {
    const replay = await this.state.storage.get<ReplayState>(STORAGE_KEY_REPLAY);
    if (replay) {
      await runReplayAlarm(this.context, replay);
      return;
    }

    const gw = await this.state.storage.get<number>(STORAGE_KEY_GW);
    if (typeof gw !== 'number' || !Number.isFinite(gw)) {
      console.warn('LiveGwDO: alarm fired without stored gw — skipping');
      return;
    }

    const isAlreadyFinished = await this.state.storage.get<boolean>(STORAGE_KEY_FINISHED);
    if (isAlreadyFinished === true) {
      if (!(await this.isFinishedFlagStale(gw))) return;
      await this.state.storage.delete(STORAGE_KEY_FINISHED);
      console.warn(`LiveGwDO[gw:${gw}]: cleared a finished flag set before the gameweek started`);
    }

    const payload = await this.fetchLivePayload(gw);
    if (!payload) return;

    await this.state.storage.delete(STORAGE_KEY_BACKOFF);

    await this.maybeCaptureGw38(gw, payload);

    const { broadcasted, kvMirror } = await this.publishChanges(gw, payload);

    const nextAlarmMs = await this.scheduleAfterTick(gw);

    const connected = this.state.getWebSockets().length;
    console.warn(
      `LiveGwDO: event=alarm gw=${gw} connected=${connected} broadcasted=${broadcasted} kv_mirror=${kvMirror} next_alarm_ms=${nextAlarmMs}`
    );
  }

  private async fetchLivePayload(gw: number): Promise<FplLiveGameweek | null> {
    const upstreamUrl = `${this.env.FPL_BASE_URL}/event/${gw}/live/`;
    let response: Response;
    try {
      response = await fetch(upstreamUrl, {
        headers: {
          'User-Agent': 'SimplyFPL-DO/1.0',
          Accept: 'application/json',
        },
      });
    } catch (err) {
      console.warn(`LiveGwDO[gw:${gw}]: upstream fetch threw: ${String(err)}`);
      await this.scheduleBackoff(null);
      return null;
    }

    if (response.status === 429 || response.status >= 500) {
      const retryAfter = parseRetryAfterMs(response.headers.get('Retry-After'));
      console.warn(`LiveGwDO[gw:${gw}]: upstream ${response.status} — backing off`);
      await this.scheduleBackoff(retryAfter);
      return null;
    }

    if (!response.ok) {
      console.warn(`LiveGwDO[gw:${gw}]: upstream ${response.status} — rescheduling normally`);
      await this.scheduleNextAlarm();
      return null;
    }

    return this.parseLivePayload(gw, response);
  }

  private async parseLivePayload(gw: number, response: Response): Promise<FplLiveGameweek | null> {
    let payload: unknown;
    try {
      payload = await response.json();
    } catch (err) {
      console.warn(`LiveGwDO[gw:${gw}]: failed to parse JSON: ${String(err)}`);
      await this.scheduleNextAlarm();
      return null;
    }

    if (!isFplLiveGameweek(payload)) {
      console.warn(`LiveGwDO[gw:${gw}]: payload failed shape check`);
      await this.scheduleNextAlarm();
      return null;
    }
    return payload;
  }

  private async publishChanges(gw: number, payload: FplLiveGameweek): Promise<PublishResult> {
    const prev = await this.state.storage.get<FplLiveGameweek>(STORAGE_KEY_SNAPSHOT);
    const changed = diffLiveSnapshots(prev ?? null, payload);

    let broadcasted = 0;
    let kvMirror: 'ok' | 'fail' = 'ok';

    if (changed.length > 0) {
      await this.state.storage.put(STORAGE_KEY_SNAPSHOT, payload);

      broadcasted = broadcastDelta(this.state.getWebSockets(), changed, `LiveGwDO[gw:${gw}]`);

      try {
        await this.env.FPL_CACHE.put(`live:gw:${gw}`, JSON.stringify(payload), {
          expirationTtl: KV_MIRROR_TTL_S,
        });
      } catch (err) {
        kvMirror = 'fail';
        console.warn(`LiveGwDO[gw:${gw}]: KV mirror failed: ${String(err)}`);
      }
    }
    return { broadcasted, kvMirror };
  }

  private async scheduleAfterTick(gw: number): Promise<number | 'sleep'> {
    const { events, fixtures } = await this.readBootstrapAndFixtures();

    const currentEvent = findCurrentEvent(events);
    if (currentEvent && currentEvent.id !== gw) {
      return this.scheduleOffGameweek();
    }

    let nextAlarmMs: number | 'sleep' = 'sleep';

    if (isGameweekFinishedAndBonusLocked(events, fixtures)) {
      await this.state.storage.put(STORAGE_KEY_FINISHED, true);
      console.warn(`LiveGwDO[gw:${gw}]: gameweek finished + bonus locked — sleeping`);
    } else {
      const cadence = pickCadenceMs(new Date(), events, fixtures);
      if (cadence === null) {
        await this.state.storage.put(STORAGE_KEY_FINISHED, true);
      } else {
        nextAlarmMs = cadence;
        await this.state.storage.setAlarm(Date.now() + cadence);
      }
    }
    return nextAlarmMs;
  }

  /**
   * The schedule for a DO whose gameweek is not the current event. The current
   * event's state says nothing about this gameweek, so it is never marked
   * finished here. It polls slowly while a client is connected and stops when
   * nobody is; the next connection sets the alarm again.
   */
  private async scheduleOffGameweek(): Promise<number | 'sleep'> {
    if (this.state.getWebSockets().length === 0) return 'sleep';
    await this.state.storage.setAlarm(Date.now() + CADENCE_IDLE_MS);
    return CADENCE_IDLE_MS;
  }

  /**
   * True when this DO is marked finished while its gameweek is the current
   * event and still running. That flag was stored before the gameweek started.
   */
  private async isFinishedFlagStale(gw: number): Promise<boolean> {
    const { events } = await this.readBootstrapAndFixtures();
    const currentEvent = findCurrentEvent(events);
    return currentEvent?.id === gw && !currentEvent.finished;
  }

  private async handleCaptureTick(gw: string): Promise<Response> {
    const gwNumber = parseGameweek(gw);
    if (gwNumber === null) {
      return new Response('invalid gw', { status: 400 });
    }
    await this.state.storage.put(STORAGE_KEY_GW, gwNumber);
    const existingAlarm = await this.state.storage.getAlarm();
    if (existingAlarm === null) {
      await this.state.storage.setAlarm(Date.now() + FIRST_ALARM_DELAY_MS);
    }
    return new Response('ok', { status: 200 });
  }

  private async maybeCaptureGw38(gw: number, data: FplLiveGameweek): Promise<void> {
    const bucket = this.env.RECORDINGS_R2;
    if (!bucket) return;
    try {
      await captureSnapshotToR2(bucket, { gw, data, nowMs: Date.now() });
    } catch (err) {
      console.warn(`LiveGwDO[gw:${gw}]: gw38 capture failed: ${String(err)}`);
    }
  }

  private async scheduleBackoff(retryAfterMs: number | null): Promise<void> {
    if (retryAfterMs !== null) {
      await this.state.storage.setAlarm(Date.now() + Math.max(retryAfterMs, BACKOFF_INITIAL_MS));
      return;
    }
    const previous = await this.state.storage.get<number>(STORAGE_KEY_BACKOFF);
    const next =
      typeof previous === 'number' && previous >= BACKOFF_INITIAL_MS
        ? Math.min(previous * 2, BACKOFF_MAX_MS)
        : BACKOFF_INITIAL_MS;
    await this.state.storage.put(STORAGE_KEY_BACKOFF, next);
    await this.state.storage.setAlarm(Date.now() + next);
  }

  private async scheduleNextAlarm(): Promise<void> {
    const { events, fixtures } = await this.readBootstrapAndFixtures();
    const cadence = pickCadenceMs(new Date(), events, fixtures);
    if (cadence === null) return;
    await this.state.storage.setAlarm(Date.now() + cadence);
  }

  private async readBootstrapAndFixtures(): Promise<{
    events: FplEvent[];
    fixtures: FplFixture[];
  }> {
    const bootstrap = await readJsonFromKv(
      this.env.FPL_CACHE,
      'fpl:/bootstrap-static/',
      isBootstrap
    );
    const fixtures =
      (await readJsonFromKv(this.env.FPL_CACHE, 'fpl:/fixtures/', isFixturesArray)) ?? [];
    return { events: bootstrap?.events ?? [], fixtures };
  }
}
