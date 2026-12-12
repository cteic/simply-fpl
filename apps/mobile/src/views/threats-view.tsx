import { useState } from 'react';

import { threats as threatsNs } from '@simplyfpl/features';
import type { Threat, ThreatPosition, ThreatStatusFilter } from '@simplyfpl/features/threats';
import { getClubColor, getCurrentGameweek, getKitUrl } from '@simplyfpl/fpl-client';
import {
  Card,
  FilterButton,
  FNote,
  PageHeader,
  SectionHeader,
  Shirt,
  Text,
  XStack,
  YStack,
} from '@simplyfpl/ui';
import type { ShirtKind } from '@simplyfpl/ui';

import { Screen } from '@/components/screen';
import { useSavedEntryId } from '@/lib/saved-team';
import { useCohortAggregates } from '@/queries/cohort-aggregates';
import { useBootstrap, useEntryPicks, useFixtures, useLiveGameweek } from '@/queries/fpl';

const { filterThreatsByStatus, resolveThreats, threatsEmptyState } = threatsNs;

const STATUS_FILTERS: readonly { label: string; value: ThreatStatusFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Playing', value: 'playing' },
  { label: 'To play', value: 'to-play' },
  { label: 'Played', value: 'played' },
  { label: "Didn't play", value: 'didnt-play' },
];

const EMPTY_THREATS: Threat[] = [];

const POSITION_TO_SHIRT: Record<ThreatPosition, ShirtKind> = {
  gk: 'gk',
  def: 'def',
  mid: 'mid',
  fwd: 'fwd',
};

/** Rows shown before the list is cut off. Past this the impact is negligible. */
const MAX_ROWS = 20;

interface ThreatRowProps {
  threat: Threat;
  last: boolean;
}

function StatCell({ value, label }: { value: string; label: string }) {
  return (
    <YStack alignItems="flex-end" width={46}>
      <Text fontFamily="$mono" fontSize={13} fontWeight="500" color="$color" numberOfLines={1}>
        {value}
      </Text>
      <Text
        fontFamily="$body"
        fontSize={8.5}
        fontWeight="600"
        textTransform="uppercase"
        letterSpacing={0.6}
        color="$colorSubtle"
        numberOfLines={1}
      >
        {label}
      </Text>
    </YStack>
  );
}

function ThreatRow({ threat, last }: ThreatRowProps) {
  const isGoalkeeper = threat.position === 'gk';
  const kitUrl = threat.teamCode > 0 ? getKitUrl(threat.teamCode, { isGoalkeeper }) : undefined;
  const clubColor = getClubColor(threat.teamShort);
  const lostLabel =
    threat.pointsLostToThreat > 0 ? `\u2212${threat.pointsLostToThreat.toFixed(1)}` : '0.0';

  // Four stat columns at a fixed 52pt each left the name column about 30pt on
  // a phone, so "Haaland" rendered as "H\u2026" and the club line wrapped one word
  // per row. Score% is dropped here because it is the lost column divided by a
  // constant, and the name gets the space.
  return (
    <XStack
      paddingHorizontal={12}
      paddingVertical={8}
      alignItems="center"
      gap={8}
      borderBottomWidth={last ? 0 : 1}
      borderBottomColor="$border"
    >
      <Shirt kind={POSITION_TO_SHIRT[threat.position]} kitUrl={kitUrl} />
      <YStack flex={1} minWidth={96}>
        <Text fontFamily="$body" fontSize={13} fontWeight="500" color="$color" numberOfLines={1}>
          {threat.name}
        </Text>
        <XStack alignItems="center" gap={4}>
          {clubColor !== undefined ? (
            <YStack
              width={7}
              height={7}
              borderRadius={4}
              backgroundColor={clubColor}
              flexShrink={0}
            />
          ) : null}
          <Text fontFamily="$body" fontSize={11} color="$colorSubtle" numberOfLines={1}>
            {`${threat.teamShort} \u00b7 ${threat.position.toUpperCase()} \u00b7 ${threat.livePoints} pts`}
          </Text>
        </XStack>
      </YStack>
      <StatCell value={`${threat.effectiveOwnershipPct.toFixed(0)}%`} label="EO" />
      <StatCell value={lostLabel} label="lost" />
      <StatCell value={`\u2212${threat.liveRankImpactIfTheyHaul.toFixed(1)}`} label="if 8 pt" />
    </XStack>
  );
}

const EMPTY_MESSAGE = {
  no_team: 'Save a team on the Home tab to see your threats.',
  unavailable: 'Threats are not available right now. Try again shortly.',
  loading: 'Loading your threats\u2026',
  no_match: 'No threats match this filter.',
} as const;

type ThreatInputs = Parameters<typeof resolveThreats>[0];

interface PendingThreatInputs {
  yourPicks: ThreatInputs['yourPicks'] | undefined;
  cohort: ThreatInputs['cohort'];
  bootstrap: ThreatInputs['bootstrap'] | undefined;
  liveGw: ThreatInputs['liveGw'] | undefined;
  fixtures: ThreatInputs['fixtures'] | undefined;
  gw: number | null;
}

function resolveThreatsWhenReady(inputs: PendingThreatInputs) {
  const { yourPicks, cohort, bootstrap, liveGw, fixtures, gw } = inputs;
  return !bootstrap || !liveGw || !yourPicks || !fixtures || gw === null
    ? null
    : resolveThreats({
        yourPicks,
        cohort,
        bootstrap,
        liveGw,
        fixtures,
        gw,
      });
}

function useResolvedThreats(entryId: number | null) {
  const { data: bootstrap, isError: isBootstrapFailed } = useBootstrap();
  const currentGw = bootstrap ? getCurrentGameweek(bootstrap) : null;
  const aggregates = useCohortAggregates(currentGw);
  const cohort = aggregates?.tiers.top_10k;
  const { data: yourPicks, isError: isPicksFailed } = useEntryPicks(
    entryId ?? 0,
    entryId === null ? null : currentGw
  );
  const { data: liveGw, isError: isLiveFailed } = useLiveGameweek(currentGw);
  const { data: fixtures, isError: isFixturesFailed } = useFixtures(currentGw);

  const resolved = resolveThreatsWhenReady({
    yourPicks,
    cohort,
    bootstrap,
    liveGw,
    fixtures,
    gw: currentGw,
  });

  return {
    resolved,
    currentGw,
    isBootstrapLoaded: bootstrap !== undefined,
    isFailed: [isBootstrapFailed, isPicksFailed, isLiveFailed, isFixturesFailed].some(Boolean),
  };
}

type ResolvedThreats = ReturnType<typeof useResolvedThreats>['resolved'];

function threatsMeta(entryId: number | null, currentGw: number | null): string {
  let meta = 'Save a team on Home to see who can hurt your rank';
  if (entryId !== null) {
    meta = `GW${currentGw ?? '\u2014'} \u00b7 players you don\u2019t own, ranked by the rank they can cost you`;
  }
  return meta;
}

function threatsFootnote(resolved: ResolvedThreats): string {
  let footnote = '';
  if (resolved?.source === 'top_10k') {
    footnote = 'Ownership and captaincy from a top-10k sample. Live points refresh every 60s.';
  } else if (resolved?.source === 'field') {
    footnote =
      'Ownership is FPL\u2019s overall figure for every squad, so captaincy is not counted. Live points refresh every 60s.';
  }
  return footnote;
}

interface StatusFilterBarProps {
  statusFilter: ThreatStatusFilter;
  onSelect: (value: ThreatStatusFilter) => void;
}

function StatusFilterBar({ statusFilter, onSelect }: StatusFilterBarProps) {
  return (
    <XStack gap={8} flexWrap="wrap">
      {STATUS_FILTERS.map((f) => (
        <FilterButton
          key={f.value}
          active={f.value === statusFilter}
          onPress={() => onSelect(f.value)}
        >
          {f.label}
        </FilterButton>
      ))}
    </XStack>
  );
}

interface ThreatsCardProps {
  visibleRows: Threat[];
  emptyMessage: string;
}

function ThreatsCard({ visibleRows, emptyMessage }: ThreatsCardProps) {
  return (
    <Card paddingHorizontal={0} paddingVertical={0}>
      <YStack paddingHorizontal={16} paddingTop={14} paddingBottom={8}>
        <SectionHeader title={`Top threats (${visibleRows.length})`} />
      </YStack>
      {visibleRows.length === 0 ? (
        <YStack paddingHorizontal={16} paddingVertical={28} alignItems="center">
          <Text fontFamily="$body" fontSize={12} color="$colorSubtle">
            {emptyMessage}
          </Text>
        </YStack>
      ) : (
        <YStack>
          {visibleRows.map((row, idx) => (
            <ThreatRow key={row.elementId} threat={row} last={idx === visibleRows.length - 1} />
          ))}
        </YStack>
      )}
    </Card>
  );
}

export function ThreatsView() {
  const { entryId } = useSavedEntryId();
  const [statusFilter, setStatusFilter] = useState<ThreatStatusFilter>('all');
  const { resolved, currentGw, isBootstrapLoaded, isFailed } = useResolvedThreats(entryId);

  const rows = resolved?.threats ?? EMPTY_THREATS;
  const visibleRows = filterThreatsByStatus(rows, statusFilter).slice(0, MAX_ROWS);

  const emptyState = threatsEmptyState({
    hasEntry: entryId !== null,
    resolved: resolved !== null,
    bootstrapLoaded: isBootstrapLoaded,
    gameweek: currentGw,
    failed: isFailed,
  });
  const emptyMessage = EMPTY_MESSAGE[emptyState];
  const footnote = threatsFootnote(resolved);

  return (
    <Screen testID="screen-threats" topInset>
      <PageHeader compact tone="stadium" title="Threats" meta={threatsMeta(entryId, currentGw)} />

      <StatusFilterBar statusFilter={statusFilter} onSelect={setStatusFilter} />

      <ThreatsCard visibleRows={visibleRows} emptyMessage={emptyMessage} />

      {footnote ? <FNote>{footnote}</FNote> : null}
    </Screen>
  );
}
