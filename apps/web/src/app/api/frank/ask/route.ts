import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import Anthropic from '@anthropic-ai/sdk';

import { computeFrankAskCacheKey } from '@simplyfpl/features/frank';
import type { FplEntrySnapshot } from '@simplyfpl/types';

import {
  buildSystemParts,
  fetchEntrySnapshot,
  loadAskContext,
  lookupCachedAnswer,
} from '@/lib/frank-ask/context';
import { isAskBody } from '@/lib/frank-ask/payloads';
import type { CountedAsker } from '@/lib/frank-ask/quota';
import {
  countUsage,
  createBudgetStore,
  loadAsker,
  reserveBudget,
  reserveQuotaRow,
} from '@/lib/frank-ask/quota';
import { streamFrankAnswer } from '@/lib/frank-ask/stream';
import { FRANK_RESERVE_TOKENS } from '@/lib/frank-budget';

const IS_FRANK_ONDEMAND_ENABLED = process.env['FEATURE_FRANK_ONDEMAND'] === 'true';

// Opens on-demand questions to free and Pro users, each with their own quota.
// Off unless set to the literal string 'true'.
const IS_FRANK_FREE_TIER_ENABLED = process.env['FEATURE_FRANK_FREE_TIER'] === 'true';

async function readQuestion(request: NextRequest): Promise<string | Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!isAskBody(body) || !body.question.trim()) {
    return NextResponse.json({ error: 'question is required' }, { status: 400 });
  }

  return body.question.trim().slice(0, 500);
}

async function loadCountedAsker(): Promise<CountedAsker | Response> {
  const asker = await loadAsker(IS_FRANK_FREE_TIER_ENABLED);
  if (asker instanceof Response) return asker;
  return countUsage(asker);
}

function quotaUsage(asker: CountedAsker, used: number) {
  return { used, softCap: asker.quota.soft, hardCap: asker.quota.hard };
}

function budgetReachedResponse(asker: CountedAsker, weeklyContext: string) {
  return NextResponse.json({
    advice: weeklyContext
      ? `Daily AI budget reached. This week's general advice: ${weeklyContext}`
      : 'Daily AI budget reached. Please try again tomorrow.',
    follow_up_question: null,
    citations: [],
    ...quotaUsage(asker, asker.used),
  });
}

function askCacheKey(question: string, snapshot: FplEntrySnapshot | null): string {
  const pickIds = snapshot?.picks?.picks.map((p) => p.element) ?? [];
  return computeFrankAskCacheKey(question, pickIds);
}

async function cachedAnswerResponse(
  asker: CountedAsker,
  cacheKey: string
): Promise<Response | null> {
  const hit = await lookupCachedAnswer(cacheKey);
  if (!hit) return null;
  return NextResponse.json({
    advice: hit.advice,
    follow_up_question: hit.follow_up_question ?? null,
    // Entries cached before grounding shipped carry no citations.
    citations: hit.citations ?? [],
    ...quotaUsage(asker, asker.used),
  });
}

export async function POST(request: NextRequest) {
  if (!IS_FRANK_ONDEMAND_ENABLED) {
    return NextResponse.json({ error: 'Feature not enabled' }, { status: 503 });
  }

  const asker = await loadCountedAsker();
  if (asker instanceof Response) return asker;

  const question = await readQuestion(request);
  if (question instanceof Response) return question;

  const snapshot = await fetchEntrySnapshot(asker.fplEntryId);
  const cacheKey = askCacheKey(question, snapshot);

  const cached = await cachedAnswerResponse(asker, cacheKey);
  if (cached) return cached;

  const askContext = await loadAskContext(snapshot, question);

  const apiKey = process.env['ANTHROPIC_API_KEY'];
  if (!apiKey) {
    return NextResponse.json({ error: 'AI service unavailable' }, { status: 503 });
  }

  const client = new Anthropic({ apiKey });
  const systemParts = buildSystemParts(askContext);

  const reservation = await reserveQuotaRow(asker, question);
  if (reservation instanceof Response) return reservation;

  const budgetStore = createBudgetStore(asker.admin);
  const budget = await reserveBudget(budgetStore, asker.admin);
  if (budget === 'over-cap') {
    await asker.admin.from('frank_queries').delete().eq('id', reservation.reservationId);
    return budgetReachedResponse(asker, askContext.weeklyContext);
  }

  return streamFrankAnswer({
    client,
    systemParts,
    question,
    cacheKey,
    admin: asker.admin,
    reservationId: reservation.reservationId,
    budgetStore,
    tokensReserved: budget === 'reserved' ? FRANK_RESERVE_TOKENS : 0,
    usage: quotaUsage(asker, reservation.usedWithReservation),
    retrievedFacts: askContext.retrievedFacts,
  });
}
