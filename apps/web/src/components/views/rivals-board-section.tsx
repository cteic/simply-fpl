'use client';

import type { RefObject } from 'react';

import { t } from '@simplyfpl/i18n';
import {
  Card,
  FNote,
  LeagueSwitcher,
  PageHeader,
  PageShell,
  ProBanner,
  RivalCell,
  RivalsWindowSelector,
  Text,
  XStack,
  YStack,
  type RivalPicksState,
} from '@simplyfpl/ui';

import { useRivalsBoardModel } from './rivals-board-model';
import type {
  OrderedRivalRow,
  RivalLookups,
  RivalsBoardData,
  RivalsBoardRow,
} from './rivals-board-model';
import { RivalsDifferentials } from './rivals-differentials';

export interface RivalsBoardProps extends RivalsBoardData {
  activeLeagueId: number;
  isPro: boolean;
  visibleLeagueIds: number[];
  hasHiddenLeagues: boolean;
  windowSize: number;
  windowOptions: readonly number[];
  onWindowSizeChange: (size: number) => void;
  onLeagueSelect: (leagueId: number) => void;
}

interface RivalsLeagueControlsProps {
  visibleLeagueIds: number[];
  activeLeagueId: number;
  hasHiddenLeagues: boolean;
  onLeagueSelect: (leagueId: number) => void;
}

function RivalsLeagueControls({
  visibleLeagueIds,
  activeLeagueId,
  hasHiddenLeagues,
  onLeagueSelect,
}: RivalsLeagueControlsProps) {
  const shouldShowLeagueSwitcher = visibleLeagueIds.length > 1;
  if (!shouldShowLeagueSwitcher && !hasHiddenLeagues) return null;
  return (
    <YStack marginBottom={12}>
      {shouldShowLeagueSwitcher ? (
        <LeagueSwitcher
          leagueIds={visibleLeagueIds}
          activeLeagueId={activeLeagueId}
          onSelect={onLeagueSelect}
        />
      ) : null}
      {hasHiddenLeagues ? (
        <ProBanner
          title={t('rivals.pro_banner_title')}
          body="You have more than one mini-league tracked. Upgrade to switch between them."
          ctaLabel="Upgrade"
          onPress={() => {
            window.location.href = '/upgrade';
          }}
        />
      ) : null}
    </YStack>
  );
}

interface RivalsWindowRowProps {
  isPro: boolean;
  windowSize: number;
  windowOptions: readonly number[];
  onWindowSizeChange: (size: number) => void;
}

function RivalsWindowRow({
  isPro,
  windowSize,
  windowOptions,
  onWindowSizeChange,
}: RivalsWindowRowProps) {
  if (!isPro) return null;
  return (
    <XStack alignItems="center" gap={8} marginBottom={12}>
      <Text fontFamily="body" fontSize="4" color="colorSubtle">
        Window
      </Text>
      <RivalsWindowSelector
        options={windowOptions}
        selected={windowSize}
        onSelect={onWindowSizeChange}
      />
    </XStack>
  );
}

function getCaptainCell(row: RivalsBoardRow | undefined, lookups: RivalLookups) {
  const captainEl = row?.captainElement ?? null;
  if (captainEl === null) {
    return { name: null, points: null };
  }
  return {
    name: lookups.playerLookup?.get(captainEl)?.web_name ?? null,
    points: lookups.liveLookup?.get(captainEl)?.stats.total_points ?? null,
  };
}

const EMPTY_ROW_STATS = {
  livePoints: 0,
  captainMultiplier: 1,
  activeChip: null,
  transferHits: 0,
  benchPointsWasted: 0,
};

function getRowStats(row: RivalsBoardRow | undefined) {
  if (!row) return EMPTY_ROW_STATS;
  return {
    livePoints: row.livePoints,
    captainMultiplier: row.captainMultiplier,
    activeChip: row.activeChip,
    transferHits: row.transferHits,
    benchPointsWasted: row.benchPointsWasted,
  };
}

export function rivalPicksState(
  row: RivalsBoardRow | undefined,
  hasPicksError: boolean
): RivalPicksState {
  if (row) return 'ready';
  return hasPicksError ? 'unavailable' : 'pending';
}

interface RivalBoardRowProps {
  orderedRow: OrderedRivalRow;
  userEntryId: number;
  picksErrors: Map<number, Error>;
  lookups: RivalLookups;
}

function RivalBoardRow({ orderedRow, userEntryId, picksErrors, lookups }: RivalBoardRowProps) {
  const { entryId, standing, row } = orderedRow;
  const isYou = entryId === userEntryId;
  const captain = getCaptainCell(row, lookups);
  const isErroredCell = picksErrors.has(entryId);
  const stats = getRowStats(row);
  return (
    <div data-rival-key={String(entryId)}>
      <RivalCell
        rank={standing.rank}
        managerName={standing.player_name}
        teamName={standing.entry_name}
        livePoints={stats.livePoints}
        captainName={captain.name}
        captainPoints={isErroredCell ? null : captain.points}
        captainMultiplier={stats.captainMultiplier}
        activeChip={stats.activeChip}
        transferHits={stats.transferHits}
        benchPointsWasted={stats.benchPointsWasted}
        isYou={isYou}
        picksState={rivalPicksState(row, isErroredCell)}
        {...(isYou ? {} : { onPress: () => {} })}
      />
    </div>
  );
}

function LiveLoadingCard() {
  return (
    <Card paddingHorizontal={16} paddingVertical={14} marginBottom={16}>
      <Text fontFamily="body" fontSize={12} color="colorSubtle">
        {t('rivals.loading_live')}
      </Text>
    </Card>
  );
}

interface RivalsBoardListProps {
  boardRef: RefObject<HTMLDivElement | null>;
  orderedRows: OrderedRivalRow[];
  userEntryId: number;
  picksErrors: Map<number, Error>;
  lookups: RivalLookups;
}

function RivalsBoardList({
  boardRef,
  orderedRows,
  userEntryId,
  picksErrors,
  lookups,
}: RivalsBoardListProps) {
  return (
    <div ref={boardRef} data-testid="rivals-board">
      <YStack gap={10} marginBottom={20}>
        {orderedRows.length === 0 ? (
          <Card paddingHorizontal={16} paddingVertical={14}>
            <Text fontFamily="body" fontSize={13} color="colorMuted">
              {t('rivals.no_rival_data')}
            </Text>
          </Card>
        ) : (
          orderedRows.map((orderedRow) => (
            <RivalBoardRow
              key={orderedRow.entryId}
              orderedRow={orderedRow}
              userEntryId={userEntryId}
              picksErrors={picksErrors}
              lookups={lookups}
            />
          ))
        )}
      </YStack>
    </div>
  );
}

export function RivalsBoardSection({
  activeLeagueId,
  isPro,
  visibleLeagueIds,
  hasHiddenLeagues,
  windowSize,
  windowOptions,
  onWindowSizeChange,
  onLeagueSelect,
  ...boardData
}: RivalsBoardProps) {
  const model = useRivalsBoardModel(boardData);

  return (
    <PageShell>
      <PageHeader tone="stadium" title={t('rivals.title')} meta={model.meta} />

      <RivalsLeagueControls
        visibleLeagueIds={visibleLeagueIds}
        activeLeagueId={activeLeagueId}
        hasHiddenLeagues={hasHiddenLeagues}
        onLeagueSelect={onLeagueSelect}
      />

      <RivalsWindowRow
        isPro={isPro}
        windowSize={windowSize}
        windowOptions={windowOptions}
        onWindowSizeChange={onWindowSizeChange}
      />

      {!model.isReady ? <LiveLoadingCard /> : null}

      <RivalsBoardList
        boardRef={model.boardRef}
        orderedRows={model.orderedRows}
        userEntryId={boardData.userEntryId}
        picksErrors={boardData.picksErrors}
        lookups={model.lookups}
      />

      <RivalsDifferentials
        target={model.differentialsTarget}
        differentials={model.differentials}
        yoursOnly={model.yoursOnly}
        theirsOnly={model.theirsOnly}
        lookups={model.lookups}
      />

      <FNote>{t('rivals.fnote')}</FNote>
    </PageShell>
  );
}
