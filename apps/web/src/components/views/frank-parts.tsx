'use client';

import { useState } from 'react';

import { t } from '@simplyfpl/i18n';
import { Text, XStack, YStack } from '@simplyfpl/ui';

import { SITE_URL } from '@/lib/site-url';

export const TIER_LABELS = { free: 'Free', pro: 'Pro', ultimate: 'Ultimate' } as const;

export interface RetrievedFact {
  id: string;
  text: string;
}

export interface AskFormResponse {
  advice: string;
  follow_up_question?: string | null;
  /** The archived facts Frank's answer drew on, so a figure can be traced. */
  citations?: RetrievedFact[];
  used?: number;
  softCap?: number;
  hardCap?: number;
}

/**
 * The facts behind the answer.
 *
 * Folded under the advice rather than given a surface of its own: it matters
 * when a user doubts a figure and should be invisible the rest of the time.
 */
export function SourceList({ facts }: { facts: readonly RetrievedFact[] }) {
  if (facts.length === 0) return null;
  return (
    <YStack gap={4} paddingTop={2}>
      <Text fontFamily="$body" fontSize={10} color="$colorSubtle" textTransform="uppercase">
        {t('frank.sources_title')}
      </Text>
      {facts.map((fact) => (
        <Text key={fact.id} fontFamily="$body" fontSize={11} color="$colorSubtle" lineHeight={16}>
          {fact.text}
        </Text>
      ))}
    </YStack>
  );
}

function buildFrankShareUrl(advice: string): string {
  const verdict = advice.slice(0, 160);
  return `${SITE_URL}/og/frank?verdict=${encodeURIComponent(verdict)}`;
}

export function AiChip() {
  return (
    <XStack
      backgroundColor="$brandBg"
      borderWidth={1}
      borderStyle="solid"
      borderColor="$brand"
      borderRadius={4}
      paddingHorizontal={6}
      paddingVertical={2}
      alignItems="center"
    >
      <Text fontFamily="$body" fontSize={9} fontWeight="700" color="$brand" letterSpacing={0.8}>
        AI-POWERED
      </Text>
    </XStack>
  );
}

export interface FollowUpChipProps {
  question: string;
  onSelect: (q: string) => void;
}

export function FollowUpChip({ question, onSelect }: FollowUpChipProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(question)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        fontFamily: 'var(--font-body, sans-serif)',
        fontSize: 12,
        color: 'var(--brand, #0F766E)',
        background: 'var(--brandBg, #F0FAF9)',
        border: '1px solid var(--brand, #0F766E)',
        borderRadius: 20,
        padding: '6px 12px',
        cursor: 'pointer',
        textAlign: 'left',
        lineHeight: 1.4,
      }}
    >
      <span style={{ opacity: 0.7 }}>💡</span> {question}
    </button>
  );
}

export function ShareButton({ advice }: { advice: string }) {
  const [isCopied, setIsCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildFrankShareUrl(advice));
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        fontFamily: 'var(--font-body, sans-serif)',
        fontSize: 11,
        fontWeight: 600,
        color: isCopied ? 'var(--positive, #166534)' : 'var(--colorSubtle, #767672)',
        background: 'none',
        border: '1px solid var(--border, #E9E8E4)',
        borderRadius: 6,
        padding: '4px 10px',
        cursor: 'pointer',
      }}
    >
      {isCopied ? '✓ Copied' : '↗ Share'}
    </button>
  );
}
