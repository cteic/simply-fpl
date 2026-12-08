import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { getSupabaseServerClient } from '@/lib/supabase-server';

export interface ProUser {
  id: string;
}

export async function requireProUser(): Promise<ProUser | Response> {
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('tier')
    .eq('id', user.id)
    .single();

  if (!profile || !['pro', 'ultimate'].includes(profile.tier)) {
    return NextResponse.json({ error: 'Pro subscription required' }, { status: 403 });
  }

  return { id: user.id };
}

export async function readJsonObject(
  request: NextRequest
): Promise<Record<string, unknown> | Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  return body as Record<string, unknown>;
}
