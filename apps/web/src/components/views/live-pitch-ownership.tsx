'use client';

import { useState } from 'react';

import { cohorts } from '@simplyfpl/features';
import type { CohortSnapshotPayload } from '@simplyfpl/features/cohorts';
import { FilterButton, Text, XStack, YStack } from '@simplyfpl/ui';

import type { LivePitchPlayer } from './live-pitch';

const { aggregateToOwnershipMap, resolvePitchOwnership } = cohorts;

type OwnershipMode = 'global' | 'top10k';

interface OwnershipValue {
  ownershipPercent: number | undefined;
  ownershipPartial: boolean;
}

export type OwnershipLookup = (playerKey: number, globalPct: number | undefined) => OwnershipValue;

function getOwnershipNote(
  ownershipMode: OwnershipMode,
  sample: { hasTop10kSample: boolean; hasTop10kFallback: boolean; top10kSampleSize: number }
): string | null {
  if (ownershipMode !== 'top10k') {
    return null;
  }
  if (!sample.hasTop10kSample) {
    return 'Top 10k sample still building — showing global ownership';
  }
  if (sample.hasTop10kFallback) {
    return `Top 10k sample building (${sample.top10kSampleSize.toLocaleString()} managers) — some shown as global`;
  }
  return `Top 10k ownership · live sample of ${sample.top10kSampleSize.toLocaleString()} managers`;
}

export function usePitchOwnership(
  top10kPayload: CohortSnapshotPayload | undefined,
  players: LivePitchPlayer[]
) {
  const [ownershipMode, setOwnershipMode] = useState<OwnershipMode>('global');

  const top10kOwnership = top10kPayload ? aggregateToOwnershipMap(top10kPayload) : undefined;

  function ownershipFor(playerKey: number, globalPct: number | undefined) {
    if (ownershipMode === 'global') {
      return { ownershipPercent: globalPct, ownershipPartial: false };
    }
    const resolved = resolvePitchOwnership(playerKey, top10kOwnership, globalPct);
    if (resolved === undefined) {
      return { ownershipPercent: undefined, ownershipPartial: false };
    }
    return { ownershipPercent: resolved.value, ownershipPartial: resolved.source === 'global' };
  }

  const top10kSampleSize = top10kPayload?.entries_sampled ?? 0;
  const hasTop10kSample = top10kOwnership !== undefined && Object.keys(top10kOwnership).length > 0;
  const hasTop10kFallback =
    ownershipMode === 'top10k' &&
    players.some(
      (p) => resolvePitchOwnership(p.key, top10kOwnership, p.ownershipPercent)?.source === 'global'
    );
  const ownershipNote = getOwnershipNote(ownershipMode, {
    hasTop10kSample,
    hasTop10kFallback,
    top10kSampleSize,
  });

  return { ownershipMode, setOwnershipMode, ownershipFor, ownershipNote };
}

interface OwnershipToggleProps {
  ownershipMode: OwnershipMode;
  onChange: (mode: OwnershipMode) => void;
  ownershipNote: string | null;
}

export function OwnershipToggle({ ownershipMode, onChange, ownershipNote }: OwnershipToggleProps) {
  return (
    <YStack gap={6}>
      <XStack alignItems="center" justifyContent="space-between" gap={8} flexWrap="wrap">
        <Text
          fontFamily="$body"
          fontSize={9.5}
          fontWeight="600"
          textTransform="uppercase"
          letterSpacing={0.6}
          color="$colorSubtle"
        >
          Ownership
        </Text>
        <XStack gap={6}>
          <FilterButton active={ownershipMode === 'global'} onPress={() => onChange('global')}>
            Global
          </FilterButton>
          <FilterButton active={ownershipMode === 'top10k'} onPress={() => onChange('top10k')}>
            Top 10k
          </FilterButton>
        </XStack>
      </XStack>
      {ownershipNote ? (
        <Text fontFamily="$body" fontSize={10.5} color="$colorMuted">
          {ownershipNote}
        </Text>
      ) : null}
    </YStack>
  );
}
