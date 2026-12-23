import type { Env } from './env';
import { jsonResponse } from './http';
import { constantTimeEqual } from './live-gw/guard';
import { dispatchNotification } from './notify/dispatch';

type DispatchOptions = Parameters<typeof dispatchNotification>[1];

function parseDispatchBody(body: unknown): DispatchOptions | Response {
  if (!body || typeof body !== 'object') {
    return jsonResponse({ error: 'Invalid body' }, 400);
  }
  const b = body as Record<string, unknown>;
  const event = b['event'];
  const userIds = Array.isArray(b['user_ids']) ? (b['user_ids'] as string[]) : undefined;
  const payload = b['payload'];
  if (typeof event !== 'string' || !payload || typeof payload !== 'object') {
    return jsonResponse({ error: 'Missing event or payload' }, 400);
  }
  return {
    event: event as Parameters<typeof dispatchNotification>[1]['event'],
    ...(userIds !== undefined ? { userIds } : {}),
    payload: payload as Parameters<typeof dispatchNotification>[1]['payload'],
  };
}

export async function handleNotifyDispatch(env: Env, request: Request): Promise<Response> {
  const secret = request.headers.get('X-Dispatch-Secret');
  if (
    !env.NOTIFY_DISPATCH_SECRET ||
    secret === null ||
    !constantTimeEqual(secret, env.NOTIFY_DISPATCH_SECRET)
  ) {
    return jsonResponse({ error: 'Forbidden' }, 403);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400);
  }
  const options = parseDispatchBody(body);
  if (options instanceof Response) return options;
  const result = await dispatchNotification(env, options);
  return jsonResponse(result);
}
