import type { FplLiveGameweek } from '@simplyfpl/types';

export interface FakeStorage {
  data: Map<string, unknown>;
  alarm: number | null;
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  getAlarm(): Promise<number | null>;
  setAlarm(when: number): Promise<void>;
}

export function createFakeStorage(): FakeStorage {
  const storage: FakeStorage = {
    data: new Map(),
    alarm: null,
    async get<T>(key: string): Promise<T | undefined> {
      return storage.data.get(key) as T | undefined;
    },
    async put(key: string, value: unknown): Promise<void> {
      storage.data.set(key, value);
    },
    async delete(key: string): Promise<void> {
      storage.data.delete(key);
    },
    async getAlarm(): Promise<number | null> {
      return storage.alarm;
    },
    async setAlarm(when: number): Promise<void> {
      storage.alarm = when;
    },
  };
  return storage;
}

export interface FakeSocket {
  sent: string[];
  send(payload: string): void;
}

export function createFakeSocket(opts: { throwOnSend?: boolean } = {}): FakeSocket {
  return {
    sent: [],
    send(payload: string) {
      if (opts.throwOnSend) throw new Error('socket dead');
      this.sent.push(payload);
    },
  };
}

export interface FakeKv {
  store: Map<string, string>;
  get(key: string, type: 'text'): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  putCalls: { key: string; value: string; ttl?: number }[];
}

export function createFakeKv(initial: Record<string, string> = {}): FakeKv {
  const store = new Map<string, string>(Object.entries(initial));
  const putCalls: FakeKv['putCalls'] = [];
  return {
    store,
    putCalls,
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, opts?: { expirationTtl?: number }) {
      store.set(key, value);
      const entry: { key: string; value: string; ttl?: number } = { key, value };
      if (opts?.expirationTtl !== undefined) entry.ttl = opts.expirationTtl;
      putCalls.push(entry);
    },
  };
}

export function makeSnapshot(totalPoints: number): FplLiveGameweek {
  return {
    elements: [
      {
        id: 1,
        stats: {
          minutes: 90,
          goals_scored: 0,
          assists: 0,
          clean_sheets: 0,
          goals_conceded: 0,
          yellow_cards: 0,
          red_cards: 0,
          saves: 0,
          bonus: 0,
          bps: 0,
          total_points: totalPoints,
          clearances_blocks_interceptions: 0,
          tackles: 0,
        },
        explain: [],
      },
    ],
  };
}
