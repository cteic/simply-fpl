import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getPostHog, loadPostHog, resetPostHogForTests } from './posthog-client';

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
});
