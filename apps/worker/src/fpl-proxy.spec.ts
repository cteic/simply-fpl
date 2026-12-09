import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Env } from './env';
import { handleFplProxy } from './fpl-proxy';

function memoryKv(): KVNamespace {
  const store = new Map<string, string>();
  const kv = {
    get: (key: string) => Promise.resolve(store.get(key) ?? null),
    put: (key: string, value: string) => {
      store.set(key, value);
      return Promise.resolve();
    },
  };
  return kv as unknown as KVNamespace;
}

function makeEnv(baseUrl: string): Env {
  return { FPL_CACHE: memoryKv(), FPL_BASE_URL: baseUrl } as unknown as Env;
}

const ctx = { waitUntil: () => undefined } as unknown as ExecutionContext;

describe('handleFplProxy', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetches from FPL_BASE_URL, so a stub can stand in for the FPL API', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response('{"id":1}')));
    vi.stubGlobal('fetch', fetchMock);

    const response = await handleFplProxy(makeEnv('http://localhost:8788'), ctx, {
      url: new URL('https://worker.example/fpl/entry/1/'),
      clientIp: '9.9.9.9',
    });

    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:8788/entry/1/');
  });
});
