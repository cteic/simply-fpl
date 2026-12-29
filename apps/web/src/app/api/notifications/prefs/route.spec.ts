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

function putRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/notifications/prefs', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

describe('PUT /api/notifications/prefs', () => {
  beforeEach(() => upsert.mockReset());

  it('saves the price drop and player availability toggles', async () => {
    const { PUT } = await import('./route');
    await PUT(putRequest({ price_drop: true, player_availability_changed: false }));
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ price_drop: true, player_availability_changed: false })
    );
  });

  it('saves a whole positive rank swing threshold', async () => {
    const { PUT } = await import('./route');
    await PUT(putRequest({ rank_swing_threshold: 2500 }));
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ rank_swing_threshold: 2500 }));
  });

  it.each([-5000, 0, 12.5])('ignores a rank swing threshold of %s', async (threshold) => {
    const { PUT } = await import('./route');
    await PUT(putRequest({ rank_swing_threshold: threshold, price_drop: true }));
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ price_drop: true }));
    expect(upsert).not.toHaveBeenCalledWith(
      expect.objectContaining({ rank_swing_threshold: expect.anything() })
    );
  });
});
