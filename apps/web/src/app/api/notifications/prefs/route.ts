import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { readJsonObject, requireProUser } from '@/lib/notification-route';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getSupabaseServerClient } from '@/lib/supabase-server';

const DEFAULT_PREFS = {
  deadline_reminder: true,
  captain_scored: true,
  bonus_confirmed: false,
  price_drop: false,
  rank_swing: false,
  rank_swing_threshold: 5000,
  goal_scored: true,
  assist: true,
  red_card: true,
  quiet_hours_start: null,
  quiet_hours_end: null,
};

export async function GET() {
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = getSupabaseAdminClient();
  const { data } = await admin
    .from('notification_prefs')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  return NextResponse.json(data ?? DEFAULT_PREFS);
}

interface PrefsUpdate {
  user_id: string;
  updated_at: string;
  deadline_reminder?: boolean;
  captain_scored?: boolean;
  bonus_confirmed?: boolean;
  goal_scored?: boolean;
  assist?: boolean;
  red_card?: boolean;
  rank_swing?: boolean;
  price_drop?: boolean;
  player_availability_changed?: boolean;
  rank_swing_threshold?: number;
  quiet_hours_start?: number | null;
  quiet_hours_end?: number | null;
}

type BooleanPrefKey =
  | 'deadline_reminder'
  | 'captain_scored'
  | 'bonus_confirmed'
  | 'goal_scored'
  | 'assist'
  | 'red_card'
  | 'rank_swing'
  | 'price_drop'
  | 'player_availability_changed';

const BOOLEAN_PREF_KEYS: readonly BooleanPrefKey[] = [
  'deadline_reminder',
  'captain_scored',
  'bonus_confirmed',
  'goal_scored',
  'assist',
  'red_card',
  'rank_swing',
  'price_drop',
  'player_availability_changed',
];

function isQuietHour(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && value >= 0 && value <= 23);
}

function isRankSwingThreshold(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function buildPrefsUpdate(userId: string, updates: Record<string, unknown>): PrefsUpdate {
  const safeUpdate: PrefsUpdate = {
    user_id: userId,
    updated_at: new Date().toISOString(),
  };

  for (const key of BOOLEAN_PREF_KEYS) {
    const value = updates[key];
    if (typeof value === 'boolean') safeUpdate[key] = value;
  }
  const threshold = updates['rank_swing_threshold'];
  if (isRankSwingThreshold(threshold)) safeUpdate.rank_swing_threshold = threshold;
  const quietStart = updates['quiet_hours_start'];
  if (isQuietHour(quietStart)) safeUpdate.quiet_hours_start = quietStart;
  const quietEnd = updates['quiet_hours_end'];
  if (isQuietHour(quietEnd)) safeUpdate.quiet_hours_end = quietEnd;

  return safeUpdate;
}

export async function PUT(request: NextRequest) {
  const user = await requireProUser();
  if (user instanceof Response) return user;

  const updates = await readJsonObject(request);
  if (updates instanceof Response) return updates;

  const safeUpdate = buildPrefsUpdate(user.id, updates);

  const admin = getSupabaseAdminClient();
  const { error } = await admin
    .from('notification_prefs')
    .upsert(safeUpdate, { onConflict: 'user_id' });

  if (error) {
    return NextResponse.json({ error: 'Failed to update prefs' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
