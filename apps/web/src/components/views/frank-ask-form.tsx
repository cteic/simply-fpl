'use client';

import { useState } from 'react';

import { useRouter } from 'next/navigation';

import type { FrankAccess } from '@simplyfpl/features/frank';
import { t } from '@simplyfpl/i18n';
import { Card, ProgressBar, SectionHeader, Skeleton, Text, XStack, YStack } from '@simplyfpl/ui';

import type { FrankQueryRow } from '@/queries/frank';

import { AiChip, FollowUpChip, ShareButton, SourceList, TIER_LABELS } from './frank-parts';
import type { AskFormResponse } from './frank-parts';
import { useAskFrank } from './use-ask-frank';
import type { QuotaStatus } from './use-ask-frank';

function AskFrankUpgradeCard({ upgradeTo }: { upgradeTo: FrankAccess['upgradeTo'] }) {
  const router = useRouter();
  const upgradeLabel = TIER_LABELS[upgradeTo ?? 'ultimate'];
  return (
    <Card paddingHorizontal={16} paddingVertical={20} alignItems="center" marginBottom={20}>
      <Text fontFamily="$body" fontSize={13} fontWeight="600" color="$color" marginBottom={6}>
        Ask Frank anything
      </Text>
      <Text
        fontFamily="$body"
        fontSize={12}
        color="$colorMuted"
        textAlign="center"
        marginBottom={10}
      >
        On-demand questions are an {upgradeLabel} feature. Your weekly advice above is included on
        every plan.
      </Text>
      <Text
        fontFamily="$body"
        fontSize={12}
        color="$brand"
        textDecorationLine="underline"
        cursor="pointer"
        onPress={() => router.push('/upgrade')}
      >
        Upgrade to {upgradeLabel} for on-demand AI queries
      </Text>
    </Card>
  );
}

interface AskFrankInputProps {
  question: string;
  setQuestion: (question: string) => void;
  isLoading: boolean;
  isStreaming: boolean;
}

function AskFrankLoading() {
  return (
    <YStack gap={8}>
      <Skeleton height={12} width="80%" />
      <Skeleton height={12} width="60%" />
      <Skeleton height={12} width="70%" />
    </YStack>
  );
}

function AskFrankInput({ question, setQuestion, isLoading, isStreaming }: AskFrankInputProps) {
  const isSubmitDisabled = isLoading || isStreaming || !question.trim();
  return (
    <>
      {isLoading ? <AskFrankLoading /> : null}
      {!isLoading ? (
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t('frank.ask_placeholder')}
          rows={3}
          disabled={isLoading || isStreaming}
          style={{
            fontFamily: 'var(--font-body, sans-serif)',
            fontSize: 13,
            padding: '10px 12px',
            borderRadius: 8,
            border: '1px solid var(--border, #E9E8E4)',
            background: 'var(--surface, #FFF)',
            color: 'var(--color, #1A1A18)',
            resize: 'vertical',
            width: '100%',
            boxSizing: 'border-box',
          }}
        />
      ) : null}
      <AskFrankSubmit
        isLoading={isLoading}
        isStreaming={isStreaming}
        isSubmitDisabled={isSubmitDisabled}
      />
    </>
  );
}

interface AskFrankSubmitProps {
  isLoading: boolean;
  isStreaming: boolean;
  isSubmitDisabled: boolean;
}

function AskFrankSubmit({ isLoading, isStreaming, isSubmitDisabled }: AskFrankSubmitProps) {
  return (
    <button
      type="submit"
      disabled={isSubmitDisabled}
      style={{
        fontFamily: 'var(--font-body, sans-serif)',
        fontSize: 12,
        fontWeight: 600,
        padding: '8px 16px',
        borderRadius: 6,
        border: 'none',
        background: isSubmitDisabled ? '#A8A8A0' : '#0F766E',
        color: '#FFF',
        cursor: isSubmitDisabled ? 'not-allowed' : 'pointer',
        alignSelf: 'flex-end',
      }}
    >
      {isLoading && 'Asking Frank…'}
      {!isLoading && isStreaming && 'Frank is thinking…'}
      {!isLoading && !isStreaming && 'Ask Frank'}
    </button>
  );
}

interface AdviceBoxProps {
  answer: AskFormResponse | null;
  streamingAdvice: string | null;
  isStreaming: boolean;
  onSelectFollowUp: (question: string) => void;
}

function StreamingCursor() {
  return (
    <span
      style={{
        display: 'inline-block',
        width: 2,
        height: 14,
        background: 'var(--color, #1A1A18)',
        marginLeft: 2,
        verticalAlign: 'middle',
        animation: 'frank-cursor-blink 1s step-end infinite',
      }}
    />
  );
}

function FollowUp({
  answer,
  onSelect,
}: {
  answer: AskFormResponse | null;
  onSelect: (question: string) => void;
}) {
  if (!answer?.follow_up_question) return null;
  return <FollowUpChip question={answer.follow_up_question} onSelect={onSelect} />;
}

function Sources({ answer }: { answer: AskFormResponse | null }) {
  if (!answer?.citations?.length) return null;
  return <SourceList facts={answer.citations} />;
}

function AdviceBox({ answer, streamingAdvice, isStreaming, onSelectFollowUp }: AdviceBoxProps) {
  const isShowingAdvice = answer !== null || streamingAdvice !== null;
  if (!isShowingAdvice) return null;
  const displayAdvice = streamingAdvice ?? answer?.advice ?? '';
  const finalAnswer = isStreaming ? null : answer;
  return (
    <YStack
      backgroundColor="$brandBg"
      borderRadius={8}
      paddingHorizontal={14}
      paddingVertical={12}
      gap={8}
    >
      <XStack alignItems="center" justifyContent="space-between">
        <AiChip />
        {finalAnswer ? <ShareButton advice={finalAnswer.advice} /> : null}
      </XStack>
      <Text fontFamily="$body" fontSize={12} color="$color" lineHeight={20}>
        {displayAdvice}
        {isStreaming ? <StreamingCursor /> : null}
      </Text>
      <Sources answer={finalAnswer} />
      <FollowUp answer={finalAnswer} onSelect={onSelectFollowUp} />
    </YStack>
  );
}

interface QuotaFooterProps {
  quotaStatus: QuotaStatus;
  period: 'week' | 'month';
  error: string | null;
}

function QuotaFooter({ quotaStatus, period, error }: QuotaFooterProps) {
  const { quotaUsed, hardCap, quotaPercent, isAtSoftCap } = quotaStatus;
  return (
    <>
      {isAtSoftCap && !error ? (
        <Text fontFamily="$body" fontSize={11} color="$colorSubtle">
          You've used {quotaUsed} of {hardCap} questions this {period}.
        </Text>
      ) : null}
      <ProgressBar
        percent={quotaPercent}
        labels={[`${quotaUsed} / ${hardCap} questions used this ${period}`]}
      />
    </>
  );
}

function HistoryItem({ query }: { query: FrankQueryRow }) {
  const resp = query.response as { advice?: string } | null;
  return (
    <YStack gap={4}>
      <Text fontFamily="$body" fontSize={12} fontWeight="600" color="$color">
        {query.question}
      </Text>
      {resp?.advice ? (
        <Text fontFamily="$body" fontSize={12} color="$colorMuted" lineHeight={18}>
          {resp.advice}
        </Text>
      ) : null}
      <Text fontFamily="$mono" fontSize={10} color="$colorSubtle">
        {new Date(query.created_at).toLocaleDateString()}
      </Text>
    </YStack>
  );
}

function HistoryPanel({ history }: { history: FrankQueryRow[] | undefined }) {
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  if (!history || history.length === 0) return null;
  return (
    <YStack
      borderTopWidth={1}
      borderTopColor="$border"
      borderStyle="solid"
      paddingHorizontal={16}
      paddingVertical={12}
    >
      <button
        type="button"
        onClick={() => setIsHistoryOpen((o) => !o)}
        style={{
          fontFamily: 'var(--font-body, sans-serif)',
          fontSize: 12,
          fontWeight: 600,
          color: 'var(--colorSubtle, #767672)',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: 0,
          textAlign: 'left',
        }}
      >
        {isHistoryOpen ? '▾' : '▸'} Past questions ({history.length})
      </button>
      {isHistoryOpen ? (
        <YStack gap={12} marginTop={12}>
          {history.map((q) => (
            <HistoryItem key={q.id} query={q} />
          ))}
        </YStack>
      ) : null}
    </YStack>
  );
}

export function AskFrankForm() {
  const ask = useAskFrank();

  if (!ask.access.canAskOnDemand) {
    return <AskFrankUpgradeCard upgradeTo={ask.access.upgradeTo} />;
  }

  return (
    <Card marginBottom={20}>
      <YStack paddingHorizontal={16} paddingTop={16} paddingBottom={4}>
        <SectionHeader title={t('frank.ask_section_title')} />
      </YStack>
      <form onSubmit={(e) => void ask.handleSubmit(e)}>
        <YStack paddingHorizontal={16} paddingBottom={16} gap={10}>
          <AskFrankInput
            question={ask.question}
            setQuestion={ask.setQuestion}
            isLoading={ask.isLoading}
            isStreaming={ask.isStreaming}
          />
          {ask.error ? (
            <Text fontFamily="$body" fontSize={12} color="$negative">
              {ask.error}
            </Text>
          ) : null}
          <AdviceBox
            answer={ask.answer}
            streamingAdvice={ask.streamingAdvice}
            isStreaming={ask.isStreaming}
            onSelectFollowUp={(q) => ask.setQuestion(q)}
          />
          <QuotaFooter quotaStatus={ask.quotaStatus} period={ask.period} error={ask.error} />
        </YStack>
      </form>
      <HistoryPanel history={ask.history} />
    </Card>
  );
}
