import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getPendingPostHog,
  getPostHog,
  loadPostHog,
  loadPostHogWithRetry,
  resetPostHogForTests,
} from './posthog-client';

const client = { name: 'posthog' };

vi.mock('posthog-js', () => ({ default: client }));

describe('posthog client loader', () => {
  beforeEach(() => {
    resetPostHogForTests();
  });

  it('has no client until one is loaded', () => {
    expect(getPostHog()).toBeNull();
  });

  it('initialises the library once, however often it is asked for', async () => {
    const init = vi.fn();
    const [first, second] = await Promise.all([loadPostHog(init), loadPostHog(init)]);
    await loadPostHog(init);
    expect(init).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledWith(client);
    expect(first).toBe(client);
    expect(second).toBe(client);
  });

  it('exposes the client only after it has been initialised', async () => {
    let seenDuringInit: unknown = 'unset';
    await loadPostHog(() => {
      seenDuringInit = getPostHog();
    });
    expect(seenDuringInit).toBeNull();
    expect(getPostHog()).toBe(client);
  });

  it('has no pending load until one is asked for, so nobody waits without consent', async () => {
    expect(getPendingPostHog()).toBeNull();
    const load = loadPostHog(() => undefined);
    expect(getPendingPostHog()).toBe(load);
    await expect(getPendingPostHog()).resolves.toBe(client);
  });

  it('forgets a failed download so the next call tries again', async () => {
    const failing = vi.fn(() => Promise.reject(new Error('offline')));
    await expect(loadPostHog(() => undefined, failing)).rejects.toThrow('offline');
    expect(getPendingPostHog()).toBeNull();
    expect(getPostHog()).toBeNull();
    await expect(loadPostHog(() => undefined)).resolves.toBe(client);
  });

  it('retries a failed download a bounded number of times', async () => {
    let calls = 0;
    const flaky = vi.fn(() => {
      calls += 1;
      if (calls < 3) return Promise.reject(new Error('offline'));
      return import('posthog-js');
    });
    const init = vi.fn();
    await expect(
      loadPostHogWithRetry(init, { attempts: 3, delayMs: 0, importer: flaky })
    ).resolves.toBe(client);
    expect(flaky).toHaveBeenCalledTimes(3);
    expect(init).toHaveBeenCalledTimes(1);
  });

  it('gives up after the last attempt', async () => {
    const failing = vi.fn(() => Promise.reject(new Error('offline')));
    await expect(
      loadPostHogWithRetry(() => undefined, { attempts: 2, delayMs: 0, importer: failing })
    ).rejects.toThrow('offline');
    expect(failing).toHaveBeenCalledTimes(2);
    expect(getPostHog()).toBeNull();
  });
});
