'use client';

import { useState } from 'react';

import { auth, frank } from '@simplyfpl/features';

import { IS_FRANK_FREE_TIER_ENABLED } from '@/lib/feature-flags';
import { useFrankHistory, useFrankQuota } from '@/queries/frank';
import type { FrankQuota } from '@/queries/frank';

import { askFrank, getRateLimitMessage } from './frank-ask-request';
import type { AskHandlers } from './frank-ask-request';
import type { AskFormResponse } from './frank-parts';

const { useAuth } = auth;
const { resolveFrankAccess } = frank;

function firstNumber(values: (number | null | undefined)[], fallback: number): number {
  const found = values.find((value) => typeof value === 'number');
  return typeof found === 'number' ? found : fallback;
}

export type QuotaStatus = ReturnType<typeof getQuotaStatus>;

function getQuotaStatus(answer: AskFormResponse | null, quota: FrankQuota | undefined) {
  const quotaUsed = firstNumber([answer?.used, quota?.used], 0);
  const softCap = firstNumber([answer?.softCap, quota?.softCap], 50);
  const hardCap = firstNumber([answer?.hardCap, quota?.hardCap], 80);
  const quotaPercent = hardCap > 0 ? Math.round((quotaUsed / hardCap) * 100) : 0;
  const isAtSoftCap = quotaUsed >= softCap;
  return { quotaUsed, hardCap, quotaPercent, isAtSoftCap };
}

function useFrankAccountData() {
  const { tier, client, user } = useAuth();
  const userId = user?.id ?? null;
  const access = resolveFrankAccess(tier, { freeTierEnabled: IS_FRANK_FREE_TIER_ENABLED });
  const { data: quota, refetch: refetchQuota } = useFrankQuota(client, userId, access.quota);
  const { data: history, refetch: refetchHistory } = useFrankHistory(client, userId);
  const period: 'week' | 'month' = access.quota?.period === 'week' ? 'week' : 'month';
  return { access, quota, refetchQuota, history, refetchHistory, period };
}

export function useAskFrank() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AskFormResponse | null>(null);
  const [streamingAdvice, setStreamingAdvice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { access, quota, refetchQuota, history, refetchHistory, period } = useFrankAccountData();

  const handlers: AskHandlers = {
    setError,
    setAnswer,
    setStreamingAdvice,
    setIsStreaming,
    setIsLoading,
    onAnswered: () => {
      setQuestion('');
      void refetchQuota();
      void refetchHistory();
    },
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setIsLoading(true);
    setIsStreaming(false);
    setStreamingAdvice(null);
    setError(null);
    setAnswer(null);

    await askFrank(question, getRateLimitMessage(period, access.upgradeTo), handlers);
  }

  return {
    access,
    question,
    setQuestion,
    answer,
    streamingAdvice,
    isLoading,
    isStreaming,
    error,
    history,
    period,
    quotaStatus: getQuotaStatus(answer, quota),
    handleSubmit,
  };
}
