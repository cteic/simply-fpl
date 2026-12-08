'use client';

import { ads, h2h } from '@simplyfpl/features';
import type { H2hResult } from '@simplyfpl/features/h2h';
import { getCurrentGameweek } from '@simplyfpl/fpl-client';
import { t } from '@simplyfpl/i18n';
import { AdSlot, FNote, PageHeader, PageShell, Text } from '@simplyfpl/ui';

import { useBootstrap, useEntry, useEntryPicks, useLiveGameweek } from '@/queries/fpl';

import { CommonBlock, DifferentialBlock, Scoreboard } from './h2h-blocks';
import PitchPair from './h2h-pitch-pair';

const { computeH2h } = h2h;

interface InnerProps {
  yourEntryId: number;
  theirEntryId: number;
}

type H2hInput = Parameters<typeof computeH2h>[0];

interface H2hQueryData {
  yourEntry: H2hInput['yourEntry'] | undefined;
  theirEntry: H2hInput['theirEntry'] | undefined;
  yourPicks: H2hInput['yourPicks'] | undefined;
  theirPicks: H2hInput['theirPicks'] | undefined;
  bootstrap: H2hInput['bootstrap'] | undefined;
  liveGw: H2hInput['liveGw'] | undefined;
}

function buildH2hResult({
  yourEntry,
  theirEntry,
  yourPicks,
  theirPicks,
  bootstrap,
  liveGw,
}: H2hQueryData): H2hResult | null {
  const ready = yourEntry && theirEntry && yourPicks && theirPicks && bootstrap && liveGw;
  return ready
    ? computeH2h({
        yourEntry,
        theirEntry,
        yourPicks,
        theirPicks,
        bootstrap,
        liveGw,
      })
    : null;
}

function useH2hData(yourEntryId: number, theirEntryId: number) {
  const { data: bootstrap, isError: isBootstrapError } = useBootstrap();
  const currentGw = bootstrap ? getCurrentGameweek(bootstrap) : null;
  const {
    data: yourEntry,
    isLoading: isYourEntryLoading,
    isError: isYourEntryError,
  } = useEntry(yourEntryId);
  const {
    data: theirEntry,
    isLoading: isTheirEntryLoading,
    isError: isTheirEntryError,
  } = useEntry(theirEntryId);
  const { data: yourPicks, isError: isYourPicksError } = useEntryPicks(yourEntryId, currentGw);
  const { data: theirPicks, isError: isTheirPicksError } = useEntryPicks(theirEntryId, currentGw);
  const { data: liveGw, isError: isLiveGwError } = useLiveGameweek(currentGw);

  const isAnyError = [
    isBootstrapError,
    isYourEntryError,
    isTheirEntryError,
    isYourPicksError,
    isTheirPicksError,
    isLiveGwError,
  ].some((flag) => flag);

  const result = buildH2hResult({
    yourEntry,
    theirEntry,
    yourPicks,
    theirPicks,
    bootstrap,
    liveGw,
  });

  return {
    currentGw,
    isAnyError,
    isEntryLoading: isYourEntryLoading || isTheirEntryLoading,
    result,
  };
}

export default function HeadToHeadInner({ yourEntryId, theirEntryId }: InnerProps) {
  const isAdFree = ads.useAdFree();
  const { currentGw, isAnyError, isEntryLoading, result } = useH2hData(yourEntryId, theirEntryId);

  if (isAnyError) {
    return (
      <PageShell>
        <PageHeader title={t('h2h.title')} meta={t('h2h.error_meta')} />
        <Text fontFamily="$body" fontSize={13} color="$colorMuted">
          We couldn't load one or both managers' live data. Check the team IDs and refresh to try
          again.
        </Text>
      </PageShell>
    );
  }

  if (isEntryLoading) {
    return (
      <PageShell>
        <PageHeader title={t('h2h.title')} meta={t('common.loading')} />
      </PageShell>
    );
  }

  if (!result) {
    return (
      <PageShell>
        <PageHeader title={t('h2h.title')} meta={t('rivals.loading_live')} />
      </PageShell>
    );
  }

  return <H2hResultView result={result} currentGw={currentGw} isAdFree={isAdFree} />;
}

interface H2hResultViewProps {
  result: H2hResult;
  currentGw: number | null;
  isAdFree: boolean;
}

function H2hResultView({ result, currentGw, isAdFree }: H2hResultViewProps) {
  const { you, them, scoreDelta, differentialYou, differentialThem, commonPicks } = result;

  return (
    <PageShell>
      <PageHeader
        tone="stadium"
        title={t('h2h.title')}
        meta={`${you.managerName || you.teamName} vs ${them.managerName || them.teamName} · GW${currentGw ?? '—'}`}
      />

      <Scoreboard you={you} them={them} scoreDelta={scoreDelta} />

      <PitchPair you={you} them={them} />

      <AdSlot placement="h2h-below-fold" minHeight={250} adFree={isAdFree} />

      <DifferentialBlock
        title={`Only ${you.managerName || 'you'} have`}
        players={differentialYou}
        empty="No differentials — you both picked the same XI."
      />

      <DifferentialBlock
        title={`Only ${them.managerName || 'they'} have`}
        players={differentialThem}
        empty=""
      />

      <CommonBlock players={commonPicks} />

      <FNote>{t('rivals.fnote')}</FNote>
    </PageShell>
  );
}
