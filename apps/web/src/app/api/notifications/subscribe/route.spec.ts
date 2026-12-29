import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const upsert = vi.fn();

vi.mock('@/lib/supabase-server', () => ({
  getSupabaseServerClient: () =>
    Promise.resolve({
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }) },
      from: () => ({
        select: () => ({
          eq: () => ({ single: () => Promise.resolve({ data: { tier: 'pro' }, error: null }) }),
        }),
      }),
    }),
}));

vi.mock('@/lib/supabase-admin', () => ({
  getSupabaseAdminClient: () => ({
    from: () => ({
      upsert: (row: unknown) => {
        upsert(row);
        return Promise.resolve({ error: null });
      },
    }),
  }),
}));

function subscribeRequest(endpoint: string): NextRequest {
  return new NextRequest('http://localhost/api/notifications/subscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint, p256dh: 'p256dh-key', auth: 'auth-key' }),
  });
}

describe('POST /api/notifications/subscribe endpoint host', () => {
  beforeEach(() => upsert.mockReset());

  it.each([
    'https://fcm.googleapis.com/fcm/send/abc123',
    'https://updates.push.services.mozilla.com/wpush/v2/abc123',
    'https://web.push.apple.com/abc123',
    'https://wns2-par02p.notify.windows.com/w/?token=abc123',
  ])('saves a subscription on the push service %s', async (endpoint) => {
    const { POST } = await import('./route');
    const res = await POST(subscribeRequest(endpoint));
    expect(res.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ endpoint }));
  });

  it.each([
    'https://storage.googleapis.com/some-bucket/collect',
    'https://fcm.googleapis.com.evil.example/fcm/send/abc123',
    'https://evil.example/push',
    'http://fcm.googleapis.com/fcm/send/abc123',
  ])('refuses the endpoint %s', async (endpoint) => {
    const { POST } = await import('./route');
    const res = await POST(subscribeRequest(endpoint));
    expect(res.status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });
});
