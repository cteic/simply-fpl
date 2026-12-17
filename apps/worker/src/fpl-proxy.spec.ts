import { afterEach, describe, expect, it, vi } from 'vitest';

import { handleFplProxy, type FplCache, type FplProxyContext, type FplProxyEnv } from './fpl-proxy';
import { makeFakeRateLimiter } from './test-support/fake-rate-limiter';

// Honours the read format, as KV does: the rate limiter reads its record with
// get(key, 'json') and rejects a raw string.
class MemoryKv implements FplCache {
  private readonly store = new Map<string, string>();

  get(key: string, type: 'text'): Promise<string | null>;
  get(key: string, type: 'json'): Promise<unknown>;
  get(key: string, type: 'text' | 'json'): Promise<unknown> {
    const raw = this.store.get(key);
    if (raw === undefined) return Promise.resolve(null);
    if (type === 'text') return Promise.resolve(raw);
    const parsed: unknown = JSON.parse(raw);
    return Promise.resolve(parsed);
  }

  put(key: string, value: string): Promise<void> {
    this.store.set(key, value);
    return Promise.resolve();
  }
}

function makeEnv(baseUrl: string): FplProxyEnv {
  return { FPL_CACHE: new MemoryKv(), FPL_BASE_URL: baseUrl, RL_PUBLIC: makeFakeRateLimiter(120) };
}

const ctx: FplProxyContext = { waitUntil: () => undefined };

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
