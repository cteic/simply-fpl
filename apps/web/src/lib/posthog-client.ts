import type { PostHog } from 'posthog-js';

let loaded: PostHog | null = null;
let pending: Promise<PostHog> | null = null;

/** The analytics client, or null until a visitor has accepted analytics. */
export function getPostHog(): PostHog | null {
  return loaded;
}

/**
 * Downloads posthog-js on first call and runs `init` on it once. The library is
 * kept out of the first-load JavaScript, so a visitor who has not accepted
 * analytics never downloads it.
 */
export function loadPostHog(init: (client: PostHog) => void): Promise<PostHog> {
  pending ??= import('posthog-js').then((module) => {
    const client = module.default;
    init(client);
    loaded = client;
    return client;
  });
  return pending;
}

/** Test seam: forgets the loaded client. */
export function resetPostHogForTests(): void {
  loaded = null;
  pending = null;
}
