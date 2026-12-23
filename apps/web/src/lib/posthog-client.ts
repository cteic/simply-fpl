import type { PostHog } from 'posthog-js';

type Importer = () => Promise<{ default: PostHog }>;

interface RetryOptions {
  attempts?: number;
  delayMs?: number;
  importer?: Importer;
}

const DEFAULT_ATTEMPTS = 3;
const DEFAULT_DELAY_MS = 5000;

let loaded: PostHog | null = null;
let pending: Promise<PostHog> | null = null;

function importPostHog(): Promise<{ default: PostHog }> {
  return import('posthog-js');
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** The analytics client, or null until a visitor has accepted analytics. */
export function getPostHog(): PostHog | null {
  return loaded;
}

/**
 * The load in progress, or null when no visitor consent has started one. Lets
 * a caller wait for the client without starting a download itself.
 */
export function getPendingPostHog(): Promise<PostHog> | null {
  return pending;
}

/**
 * Downloads posthog-js on first call and runs `init` on it once. The library is
 * kept out of the first-load JavaScript, so a visitor who has not accepted
 * analytics never downloads it. A failed download is forgotten, so a later call
 * tries again.
 */
export function loadPostHog(
  init: (client: PostHog) => void,
  importer: Importer = importPostHog
): Promise<PostHog> {
  if (pending) return pending;
  const attempt = importer().then((module) => {
    const client = module.default;
    init(client);
    loaded = client;
    return client;
  });
  pending = attempt;
  attempt.catch(() => {
    if (pending === attempt) pending = null;
  });
  return attempt;
}

/** `loadPostHog`, tried again after a pause when the download fails. */
export async function loadPostHogWithRetry(
  init: (client: PostHog) => void,
  { attempts = DEFAULT_ATTEMPTS, delayMs = DEFAULT_DELAY_MS, importer }: RetryOptions = {}
): Promise<PostHog> {
  let failure: unknown = new Error('posthog-js was not requested');
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) await wait(delayMs);
    try {
      return await loadPostHog(init, importer);
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

/** Test seam: forgets the loaded client. */
export function resetPostHogForTests(): void {
  loaded = null;
  pending = null;
}
