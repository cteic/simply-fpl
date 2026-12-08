import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { readJsonObject, requireProUser } from '@/lib/notification-route';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getSupabaseServerClient } from '@/lib/supabase-server';

export async function GET() {
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from('league_rank_alert_subs')
    .select('id,league_id,top_n,swing_n,created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });

  if (error) {
    return NextResponse.json({ error: 'Failed to fetch alerts' }, { status: 500 });
  }

  return NextResponse.json(data ?? []);
}

function positiveIntegerOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

export async function POST(request: NextRequest) {
  const user = await requireProUser();
  if (user instanceof Response) return user;

  const body = await readJsonObject(request);
  if (body instanceof Response) return body;

  const { league_id, top_n, swing_n } = body;

  if (typeof league_id !== 'number' || !Number.isInteger(league_id) || league_id <= 0) {
    return NextResponse.json({ error: 'Invalid league_id' }, { status: 400 });
  }

  const safeTopN = positiveIntegerOrNull(top_n);
  const safeSwingN = positiveIntegerOrNull(swing_n);

  if (safeTopN === null && safeSwingN === null) {
    return NextResponse.json(
      { error: 'At least one of top_n or swing_n must be set' },
      { status: 400 }
    );
  }

  const admin = getSupabaseAdminClient();
  const { error } = await admin.from('league_rank_alert_subs').upsert(
    {
      user_id: user.id,
      league_id,
      top_n: safeTopN,
      swing_n: safeSwingN,
    },
    { onConflict: 'user_id,league_id' }
  );

  if (error) {
    return NextResponse.json({ error: 'Failed to save alert' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  const { league_id } = body as Record<string, unknown>;

  if (typeof league_id !== 'number' || !Number.isInteger(league_id) || league_id <= 0) {
    return NextResponse.json({ error: 'Invalid league_id' }, { status: 400 });
  }

  const admin = getSupabaseAdminClient();
  await admin
    .from('league_rank_alert_subs')
    .delete()
    .eq('user_id', user.id)
    .eq('league_id', league_id);

  return NextResponse.json({ ok: true });
}
