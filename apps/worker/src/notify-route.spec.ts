import { describe, expect, it } from 'vitest';

import type { Env } from './env';
import { handleNotifyDispatch } from './notify-route';

const SECRET = 'dispatch-secret-value';

function makeEnv(secret: string | undefined): Env {
  const env: Partial<Env> = {};
  if (secret !== undefined) env.NOTIFY_DISPATCH_SECRET = secret;
  return env as Env;
}

function dispatchRequest(secret: string | null, body = 'not json'): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret !== null) headers['X-Dispatch-Secret'] = secret;
  return new Request('https://worker.example/notify/dispatch', { method: 'POST', headers, body });
}

describe('POST /notify/dispatch secret check', () => {
  it('refuses a request with no secret header', async () => {
    const res = await handleNotifyDispatch(makeEnv(SECRET), dispatchRequest(null));
    expect(res.status).toBe(403);
  });

  it('refuses a wrong secret', async () => {
    const res = await handleNotifyDispatch(makeEnv(SECRET), dispatchRequest('wrong-value'));
    expect(res.status).toBe(403);
  });

  it('refuses a secret that is only a prefix of the real one', async () => {
    const res = await handleNotifyDispatch(makeEnv(SECRET), dispatchRequest('dispatch-secret'));
    expect(res.status).toBe(403);
  });

  it('refuses every request when no secret is configured', async () => {
    const res = await handleNotifyDispatch(makeEnv(undefined), dispatchRequest(''));
    expect(res.status).toBe(403);
  });

  it('lets the right secret through to body parsing', async () => {
    const res = await handleNotifyDispatch(makeEnv(SECRET), dispatchRequest(SECRET));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid JSON' });
  });
});
