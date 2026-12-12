import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import { useQuery } from '@tanstack/react-query';

import { fplClient } from '@simplyfpl/fpl-client';
import type { FplLiveElement, FplLiveGameweek } from '@simplyfpl/types';

import { setLiveLastUpdate } from './live-activity';

const DEFAULT_API_URL = 'http://localhost:8787';
const MAX_FAILURES_BEFORE_FALLBACK = 3;
const RECONNECT_BACKOFFS_MS = [1_000, 2_000, 4_000];
const POLL_INTERVAL_MS = 60_000;

export interface UseLiveSnapshotResult {
  data: FplLiveGameweek | undefined;
  source: 'ws' | 'polling' | 'idle';
  isFallback: boolean;
}

interface IncomingMessage {
  type?: unknown;
  data?: unknown;
  elements?: unknown;
  ts?: unknown;
}

function isLiveElement(value: unknown): value is FplLiveElement {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { id?: unknown; stats?: unknown };
  return typeof candidate.id === 'number' && typeof candidate.stats === 'object';
}

function isLiveGameweek(value: unknown): value is FplLiveGameweek {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { elements?: unknown };
  return Array.isArray(candidate.elements);
}

export function buildWsUrl(apiUrl: string, gw: number): string {
  const wsUrl = apiUrl.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
  return `${wsUrl.replace(/\/$/, '')}/live/ws?gw=${gw}`;
}

export function applyDelta(
  current: FplLiveGameweek | undefined,
  changed: FplLiveElement[]
): FplLiveGameweek {
  const base = current ?? { elements: [] };
  const byId = new Map<number, FplLiveElement>();
  for (const el of base.elements) byId.set(el.id, el);
  for (const el of changed) byId.set(el.id, el);
  return { elements: Array.from(byId.values()) };
}

/**
 * The stored snapshot, but only for the gameweek it was received for. The
 * socket for a new gameweek takes a moment to deliver, and until it does the
 * stored data is last gameweek's. Handing that out under the new gameweek let
 * callers diff one gameweek against another.
 */
export function snapshotForGameweek<T>(
  stored: T | undefined,
  storedGameweek: number | null,
  gameweek: number | null
): T | undefined {
  return gameweek !== null && storedGameweek === gameweek ? stored : undefined;
}

type Setter<T> = Dispatch<SetStateAction<T>>;

interface SocketSession {
  WSImpl: typeof WebSocket;
  apiUrl: string;
  gw: number;
  isCancelled: boolean;
  failuresRef: { current: number };
  wsRef: { current: WebSocket | null };
  reconnectTimerRef: { current: ReturnType<typeof setTimeout> | null };
  setData: Setter<FplLiveGameweek | undefined>;
  setDataGameweek: Setter<number | null>;
  setShouldFallback: Setter<boolean>;
}

function clearReconnect(session: SocketSession): void {
  if (session.reconnectTimerRef.current !== null) {
    clearTimeout(session.reconnectTimerRef.current);
    session.reconnectTimerRef.current = null;
  }
}

function parseMessage(event: MessageEvent): IncomingMessage | null {
  const raw = typeof event.data === 'string' ? event.data : null;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as IncomingMessage;
  } catch {
    return null;
  }
}

function messageTimestamp(parsed: IncomingMessage): number {
  return typeof parsed.ts === 'number' ? parsed.ts : Date.now();
}

function handleMessage(session: SocketSession, event: MessageEvent): void {
  const parsed = parseMessage(event);
  if (!parsed) return;
  if (parsed.type === 'snapshot' && isLiveGameweek(parsed.data)) {
    session.setData(parsed.data);
    session.setDataGameweek(session.gw);
    setLiveLastUpdate(messageTimestamp(parsed));
  } else if (parsed.type === 'delta' && Array.isArray(parsed.elements)) {
    const changed = parsed.elements.filter(isLiveElement);
    if (changed.length === 0) return;
    session.setData((current) => applyDelta(current, changed));
    session.setDataGameweek(session.gw);
    setLiveLastUpdate(messageTimestamp(parsed));
  }
}

function handleFailure(session: SocketSession): void {
  session.failuresRef.current += 1;
  if (session.failuresRef.current >= MAX_FAILURES_BEFORE_FALLBACK) {
    session.setShouldFallback(true);
    return;
  }
  const delay =
    RECONNECT_BACKOFFS_MS[session.failuresRef.current - 1] ??
    RECONNECT_BACKOFFS_MS[RECONNECT_BACKOFFS_MS.length - 1] ??
    1_000;
  clearReconnect(session);
  session.reconnectTimerRef.current = setTimeout(() => {
    connect(session);
  }, delay);
}

function connect(session: SocketSession): void {
  if (session.isCancelled) return;
  const url = buildWsUrl(session.apiUrl, session.gw);
  let socket: WebSocket;
  try {
    socket = new session.WSImpl(url);
  } catch {
    handleFailure(session);
    return;
  }
  session.wsRef.current = socket;

  socket.onopen = () => {
    session.failuresRef.current = 0;
  };

  socket.onmessage = (event: MessageEvent) => {
    handleMessage(session, event);
  };

  socket.onerror = () => {
    handleFailure(session);
  };

  socket.onclose = () => {
    if (session.isCancelled) return;
    handleFailure(session);
  };
}

function closeSocket(session: SocketSession): void {
  const sock = session.wsRef.current;
  if (sock) {
    sock.onopen = null;
    sock.onmessage = null;
    sock.onerror = null;
    sock.onclose = null;
    try {
      sock.close();
    } catch {
      /* swallow */
    }
    session.wsRef.current = null;
  }
}

function useLiveSocket(
  gw: number | null,
  apiUrl: string,
  webSocketImpl: typeof WebSocket | undefined
) {
  const [storedData, setData] = useState<FplLiveGameweek | undefined>(undefined);
  const [dataGameweek, setDataGameweek] = useState<number | null>(null);
  const [shouldFallback, setShouldFallback] = useState(false);
  const failuresRef = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (gw === null) return;
    if (shouldFallback) return;

    const WSImpl = webSocketImpl ?? (typeof WebSocket !== 'undefined' ? WebSocket : null);
    if (!WSImpl) {
      setShouldFallback(true);
      return;
    }

    const session: SocketSession = {
      WSImpl,
      apiUrl,
      gw,
      isCancelled: false,
      failuresRef,
      wsRef,
      reconnectTimerRef,
      setData,
      setDataGameweek,
      setShouldFallback,
    };

    connect(session);

    return () => {
      session.isCancelled = true;
      clearReconnect(session);
      closeSocket(session);
    };
  }, [gw, apiUrl, shouldFallback, webSocketImpl]);

  return { storedData, dataGameweek, shouldFallback };
}

function usePollingFallback(gw: number | null, shouldFallback: boolean) {
  return useQuery({
    queryKey: ['live-snapshot-fallback', gw],
    queryFn: async () => {
      if (gw === null) throw new Error('gw required');
      const result = await fplClient.getLiveGameweek(gw);
      setLiveLastUpdate(Date.now());
      return result;
    },
    enabled: gw !== null && shouldFallback,
    refetchInterval: POLL_INTERVAL_MS,
  });
}

export function useLiveSnapshot(
  gw: number | null,
  options: { apiUrl?: string; webSocketImpl?: typeof WebSocket } = {}
): UseLiveSnapshotResult {
  const apiUrl =
    options.apiUrl ??
    (typeof process !== 'undefined' ? process.env['NEXT_PUBLIC_API_URL'] : undefined) ??
    DEFAULT_API_URL;

  const { storedData, dataGameweek, shouldFallback } = useLiveSocket(
    gw,
    apiUrl,
    options.webSocketImpl
  );

  const polling = usePollingFallback(gw, shouldFallback);

  if (shouldFallback) {
    return {
      data: polling.data,
      source: 'polling',
      isFallback: true,
    };
  }

  const data = snapshotForGameweek(storedData, dataGameweek, gw);
  return {
    data,
    source: data ? 'ws' : 'idle',
    isFallback: false,
  };
}
