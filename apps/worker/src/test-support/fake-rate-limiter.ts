import type { RateLimitBindings, RateLimiter } from '../env';

/** An in-memory stand-in for one Workers Rate Limiting binding. */
export interface FakeRateLimiter extends RateLimiter {
  /** Every key passed to `limit`, in call order. */
  readonly keys: string[];
  /** Sets the count for a key, as if that many requests already ran this period. */
  seed(key: string, count: number): void;
}

export function makeFakeRateLimiter(limit: number): FakeRateLimiter {
  const counts = new Map<string, number>();
  const keys: string[] = [];
  return {
    keys,
    seed(key: string, count: number): void {
      counts.set(key, count);
    },
    async limit({ key }: { key: string }): Promise<{ success: boolean }> {
      keys.push(key);
      const count = counts.get(key) ?? 0;
      if (count >= limit) return { success: false };
      counts.set(key, count + 1);
      return { success: true };
    },
  };
}

/** A binding whose `limit` call always throws, like a runtime fault. */
export function makeThrowingRateLimiter(): RateLimiter {
  return {
    limit(): Promise<{ success: boolean }> {
      return Promise.reject(new Error('rate limiter unavailable'));
    },
  };
}

type FakeRateLimitBindings = { [Name in keyof RateLimitBindings]: FakeRateLimiter };

/** Fakes for every binding, with the limits wrangler.toml sets in production. */
export function makeFakeRateLimitBindings(): FakeRateLimitBindings {
  return {
    RL_PUBLIC: makeFakeRateLimiter(120),
    RL_STATUS: makeFakeRateLimiter(10),
    RL_SNAPSHOT: makeFakeRateLimiter(30),
    RL_SLIM: makeFakeRateLimiter(60),
    RL_FRANK_WEEKLY: makeFakeRateLimiter(60),
    RL_LIVE_WS: makeFakeRateLimiter(60),
  };
}
