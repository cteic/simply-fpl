import type { FplLiveGameweek } from '@simplyfpl/types';

import {
  computeNextEmitDelayMs,
  isValidRecordingId,
  loadRecordingText,
  parseRecording,
  parseSpeed,
  type ReplayRow,
} from '../replay';
import { diffLiveSnapshots } from '../snapshot-diff';
import {
  broadcastDelta,
  sendSnapshot,
  STORAGE_KEY_GW,
  STORAGE_KEY_REPLAY,
  STORAGE_KEY_REPLAY_ROWS,
  STORAGE_KEY_SNAPSHOT,
  type LiveGwContext,
  type ReplayState,
} from './shared';

export interface ReplayConnectRequest {
  gw: string;
  rawRecordingId: string;
  rawSpeed: string | null;
}

interface ReplayRejection {
  code: number;
  message: string;
  failureContext: string;
}

function rejectReplay(server: WebSocket, { code, message, failureContext }: ReplayRejection): void {
  try {
    server.send(JSON.stringify({ type: 'error', message }));
    server.close(code, message);
  } catch (err) {
    console.warn(`LiveGwDO[replay]: failed to close on ${failureContext}: ${String(err)}`);
  }
}

async function loadReplayRows(
  lg: LiveGwContext,
  server: WebSocket,
  recordingId: string
): Promise<ReplayRow[] | null> {
  const text = await loadRecordingText(lg.env, recordingId);
  if (!text) {
    console.warn(`LiveGwDO[replay]: recording "${recordingId}" not found`);
    rejectReplay(server, {
      code: 1011,
      message: 'recording not found',
      failureContext: 'missing recording',
    });
    return null;
  }
  const parsed = parseRecording(text);
  if (parsed.length === 0) {
    console.warn(`LiveGwDO[replay]: recording "${recordingId}" had no usable rows`);
    rejectReplay(server, { code: 1011, message: 'recording empty', failureContext: 'empty' });
    return null;
  }
  return parsed;
}

interface ReplayStart {
  gw: string;
  recordingId: string;
  speed: number;
}

async function startReplay(
  lg: LiveGwContext,
  server: WebSocket,
  { gw, recordingId, speed }: ReplayStart
): Promise<void> {
  const rows = await loadReplayRows(lg, server, recordingId);
  if (!rows) return;
  const firstRow = rows[0];
  if (!firstRow) return;
  const state: ReplayState = {
    recordingId,
    speed,
    rowIndex: 0,
    firstRowTsMs: Date.parse(firstRow.ts),
    replayStartMs: Date.now(),
  };
  await lg.state.storage.put(STORAGE_KEY_REPLAY, state);
  await lg.state.storage.put(STORAGE_KEY_REPLAY_ROWS, rows);
  await lg.state.storage.put(STORAGE_KEY_SNAPSHOT, firstRow.data);
  await lg.state.storage.put(STORAGE_KEY_GW, firstRow.gw);

  sendSnapshot(
    server,
    firstRow.data,
    `LiveGwDO[replay:${recordingId}]: failed to send initial snapshot`
  );

  const nextDelay = computeNextEmitDelayMs({
    rows,
    rowIndex: 1,
    firstRowTsMs: state.firstRowTsMs,
    replayStartMs: state.replayStartMs,
    speed,
    nowMs: Date.now(),
  });
  if (nextDelay !== null) {
    await lg.state.storage.setAlarm(Date.now() + nextDelay);
  }
  console.warn(`LiveGwDO[replay:${recordingId}] gw:${gw}: started ${rows.length} rows @ ${speed}x`);
}

export async function connectReplay(
  lg: LiveGwContext,
  server: WebSocket,
  { gw, rawRecordingId, rawSpeed }: ReplayConnectRequest
): Promise<void> {
  if (!isValidRecordingId(rawRecordingId)) {
    console.warn(`LiveGwDO[replay]: invalid recording id "${rawRecordingId}"`);
    rejectReplay(server, {
      code: 1008,
      message: 'invalid recording id',
      failureContext: 'bad id',
    });
    return;
  }

  const speed = parseSpeed(rawSpeed);

  const existingState = await lg.state.storage.get<ReplayState>(STORAGE_KEY_REPLAY);
  const rows = await lg.state.storage.get<ReplayRow[]>(STORAGE_KEY_REPLAY_ROWS);

  if (existingState?.recordingId !== rawRecordingId || existingState.speed !== speed || !rows) {
    await startReplay(lg, server, { gw, recordingId: rawRecordingId, speed });
    return;
  }

  const snapshot = await lg.state.storage.get<FplLiveGameweek>(STORAGE_KEY_SNAPSHOT);
  if (snapshot) {
    sendSnapshot(
      server,
      snapshot,
      `LiveGwDO[replay:${rawRecordingId}]: failed to send catch-up snapshot`
    );
  }
}

export async function runReplayAlarm(lg: LiveGwContext, replay: ReplayState): Promise<void> {
  const rows = await lg.state.storage.get<ReplayRow[]>(STORAGE_KEY_REPLAY_ROWS);
  if (!rows || rows.length === 0) {
    console.warn(`LiveGwDO[replay:${replay.recordingId}]: rows missing — stopping`);
    return;
  }

  if (replay.rowIndex >= rows.length) {
    console.warn(`LiveGwDO[replay:${replay.recordingId}]: exhausted ${rows.length} rows`);
    return;
  }

  const row = rows[replay.rowIndex];
  if (!row) return;

  const prev = await lg.state.storage.get<FplLiveGameweek>(STORAGE_KEY_SNAPSHOT);
  const changed = diffLiveSnapshots(prev ?? null, row.data);

  if (changed.length > 0) {
    await lg.state.storage.put(STORAGE_KEY_SNAPSHOT, row.data);
    broadcastDelta(lg.state.getWebSockets(), changed, `LiveGwDO[replay:${replay.recordingId}]`);
  }

  const nextIndex = replay.rowIndex + 1;
  const updated: ReplayState = { ...replay, rowIndex: nextIndex };
  await lg.state.storage.put(STORAGE_KEY_REPLAY, updated);

  const nextDelay = computeNextEmitDelayMs({
    rows,
    rowIndex: nextIndex,
    firstRowTsMs: replay.firstRowTsMs,
    replayStartMs: replay.replayStartMs,
    speed: replay.speed,
    nowMs: Date.now(),
  });
  if (nextDelay !== null) {
    await lg.state.storage.setAlarm(Date.now() + nextDelay);
  }
}
