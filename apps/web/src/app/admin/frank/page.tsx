import type { CSSProperties } from 'react';

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getSupabaseServerClient } from '@/lib/supabase-server';

export const metadata: Metadata = {
  title: 'Frank usage admin',
  description: 'Internal Frank usage dashboard. Not part of the public site.',
  robots: { index: false, follow: false },
};

const FRANK_ADMIN_EMAILS = (process.env['FRANK_ADMIN_EMAILS'] ?? '')
  .split(',')
  .map((e) => e.trim())
  .filter(Boolean);

interface MonthlyRow {
  user_id: string;
  query_count: number;
  tokens_in_total: number;
  tokens_out_total: number;
}

async function getMonthlyStats(): Promise<MonthlyRow[]> {
  try {
    const admin = getSupabaseAdminClient();
    const startOfMonth = new Date();
    startOfMonth.setUTCDate(1);
    startOfMonth.setUTCHours(0, 0, 0, 0);

    const { data } = await admin
      .from('frank_queries')
      .select('user_id, tokens_in, tokens_out')
      .gte('created_at', startOfMonth.toISOString());

    if (!data) return [];

    const byUser = new Map<string, MonthlyRow>();
    for (const row of data) {
      const existing = byUser.get(row.user_id) ?? {
        user_id: row.user_id,
        query_count: 0,
        tokens_in_total: 0,
        tokens_out_total: 0,
      };
      existing.query_count += 1;
      existing.tokens_in_total += row.tokens_in ?? 0;
      existing.tokens_out_total += row.tokens_out ?? 0;
      byUser.set(row.user_id, existing);
    }

    return [...byUser.values()].sort((a, b) => b.query_count - a.query_count);
  } catch {
    return [];
  }
}

interface UsageTotals {
  queries: number;
  tokensIn: number;
  tokensOut: number;
}

const MAIN_STYLE: CSSProperties = {
  maxWidth: 720,
  margin: '0 auto',
  padding: '32px 16px',
  fontFamily: 'var(--font-body, sans-serif)',
  fontSize: 13,
  color: 'var(--color, #1A1A18)',
};

const TABLE_STYLE: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 12,
};

const USER_ID_CELL_STYLE: CSSProperties = {
  padding: '6px 8px',
  fontFamily: 'var(--font-mono, monospace)',
  fontSize: 11,
  color: 'var(--colorSubtle, #767672)',
};

const ROW_STYLE: CSSProperties = { borderBottom: '1px solid var(--border, #E9E8E4)' };
const CELL_STYLE: CSSProperties = { padding: '6px 8px' };
const NUMBER_CELL_STYLE: CSSProperties = { padding: '6px 8px', textAlign: 'right' };

interface UsageRowProps {
  row: MonthlyRow;
}

function UsageRow({ row }: UsageRowProps) {
  return (
    <tr style={ROW_STYLE}>
      <td style={USER_ID_CELL_STYLE}>{row.user_id}</td>
      <td style={NUMBER_CELL_STYLE}>{row.query_count}</td>
      <td style={NUMBER_CELL_STYLE}>{row.tokens_in_total.toLocaleString()}</td>
      <td style={NUMBER_CELL_STYLE}>{row.tokens_out_total.toLocaleString()}</td>
    </tr>
  );
}

interface UsageTableProps {
  stats: MonthlyRow[];
  totals: UsageTotals;
}

function UsageTable({ stats, totals }: UsageTableProps) {
  return (
    <table style={TABLE_STYLE}>
      <thead>
        <tr style={{ borderBottom: '1px solid var(--border, #E9E8E4)', textAlign: 'left' }}>
          <th style={{ padding: '6px 8px', fontWeight: 600 }}>User ID</th>
          <th style={{ padding: '6px 8px', fontWeight: 600, textAlign: 'right' }}>Queries</th>
          <th style={{ padding: '6px 8px', fontWeight: 600, textAlign: 'right' }}>Tokens in</th>
          <th style={{ padding: '6px 8px', fontWeight: 600, textAlign: 'right' }}>Tokens out</th>
        </tr>
      </thead>
      <tbody>
        {stats.map((row) => (
          <UsageRow key={row.user_id} row={row} />
        ))}
      </tbody>
      <tfoot>
        <tr style={{ borderTop: '2px solid var(--border, #E9E8E4)', fontWeight: 600 }}>
          <td style={CELL_STYLE}>Total</td>
          <td style={NUMBER_CELL_STYLE}>{totals.queries}</td>
          <td style={NUMBER_CELL_STYLE}>{totals.tokensIn.toLocaleString()}</td>
          <td style={NUMBER_CELL_STYLE}>{totals.tokensOut.toLocaleString()}</td>
        </tr>
      </tfoot>
    </table>
  );
}

export default async function AdminFrankPage() {
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email || !FRANK_ADMIN_EMAILS.includes(user.email)) {
    notFound();
  }

  const stats = await getMonthlyStats();

  const totals: UsageTotals = {
    queries: stats.reduce((s, r) => s + r.query_count, 0),
    tokensIn: stats.reduce((s, r) => s + r.tokens_in_total, 0),
    tokensOut: stats.reduce((s, r) => s + r.tokens_out_total, 0),
  };

  const now = new Date();
  const monthLabel = now.toLocaleString('default', { month: 'long', year: 'numeric' });

  return (
    <main style={MAIN_STYLE}>
      <h1 style={{ fontSize: 18, fontWeight: 600, marginBottom: 4 }}>Frank admin</h1>
      <p style={{ fontSize: 12, color: 'var(--colorSubtle, #767672)', marginBottom: 24 }}>
        {monthLabel} · {stats.length} users · {totals.queries} queries
      </p>

      <UsageTable stats={stats} totals={totals} />
    </main>
  );
}
