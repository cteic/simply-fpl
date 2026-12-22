'use client';

import { useState } from 'react';

import { useTranslation } from '@simplyfpl/i18n';
import type { FplLeagueStanding, LeaguePosition } from '@simplyfpl/types';
import {
  AdSlot,
  Text,
  touchline,
  TouchlineButton,
  TouchlineFrank,
  TouchlineTable,
  TouchlineTitle,
  XStack,
  YStack,
} from '@simplyfpl/ui';

interface TouchlineLeagueProps {
  name: string;
  isAdFree: boolean;
  isLive: boolean;
  standings: FplLeagueStanding[];
  chunkSize: number;
  myEntryId: number | undefined;
  position: LeaguePosition | null;
  summary: string | undefined;
  onSelect: ((entryId: number) => void) | undefined;
}

// Use FPL's standings throughout this view. The separately fetched live rivals
// window is partial and cannot give a reliable total or position for everyone.
export function touchlineLeagueRows(standings: FplLeagueStanding[], myEntryId: number | undefined) {
  const idx = standings.findIndex((standing) => standing.entry === myEntryId);
  const me = standings[idx];
  const rival = me ? (standings[idx - 1] ?? standings[idx + 1]) : undefined;
  const rows = standings.map((standing) => ({
    id: standing.entry,
    rank: standing.rank,
    team: standing.entry_name || standing.player_name,
    manager: standing.entry_name ? standing.player_name : undefined,
    gw: standing.event_total,
    total: standing.total,
    movement: standing.last_rank > 0 ? standing.last_rank - standing.rank : 0,
    ...(me ? { gap: standing.total - me.total } : {}),
    isMe: standing.entry === myEntryId,
  }));
  return { me, rival, rows };
}

interface MatchupProps {
  me: FplLeagueStanding;
  rival: FplLeagueStanding;
  onSelect: (entryId: number) => void;
}

function TouchlineMatchup({ me, rival, onSelect }: MatchupProps) {
  const { t } = useTranslation();
  return (
    <XStack
      render="button"
      role="button"
      cursor="pointer"
      alignItems="center"
      backgroundColor={touchline.night}
      borderLeftWidth={4}
      borderColor={touchline.mint}
      padding={12}
      gap={8}
      onPress={() => onSelect(rival.entry)}
    >
      <YStack flex={1} minWidth={0} gap={3}>
        <Text fontSize={12} fontWeight="700" color={touchline.pale}>
          {t('h2h.title')} · {t('league_table.col_gw')}
        </Text>
        <Text numberOfLines={1} fontSize={16} fontWeight="700" color={touchline.cream}>
          {rival.entry_name || rival.player_name}
        </Text>
      </YStack>
      <Text fontFamily="mono" fontSize={20} color={touchline.mint}>
        {me.event_total} – {rival.event_total} ›
      </Text>
    </XStack>
  );
}

function LeagueTabs({ isDuel, setDuel }: { isDuel: boolean; setDuel: (value: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <XStack padding={8} gap={4}>
      <YStack flex={1}>
        <TouchlineButton
          label={t('touchline.table')}
          active={!isDuel}
          onPress={() => setDuel(false)}
        />
      </YStack>
      <YStack flex={1}>
        <TouchlineButton label={t('h2h.title')} active={isDuel} onPress={() => setDuel(true)} />
      </YStack>
    </XStack>
  );
}

function LeagueTitle({ name, isLive, position }: TouchlineLeagueProps) {
  const { t } = useTranslation();
  const badges = [];
  if (isLive) badges.push(t('league_card.badge_live'));
  if (position) {
    badges.push(
      position.managers === null
        ? t('league_card.position_only', { rank: position.rank })
        : t('league_card.position', { rank: position.rank, count: position.managers })
    );
  }
  return <TouchlineTitle title={name} meta={badges.join(' · ')} />;
}

function FrankSummary({ summary, position }: TouchlineLeagueProps) {
  if (!summary) return null;
  return (
    <TouchlineFrank
      note={summary}
      celebrate={(position?.movement ?? 0) > 0}
      onPress={() => window.location.assign('/frank')}
    />
  );
}

/** A size below one would never advance, so it is treated as one. */
export function chunkRows<T>(rows: readonly T[], chunkSize: number): T[][] {
  const size = Math.max(1, Math.floor(chunkSize) || 1);
  const chunks: T[][] = [];
  for (let i = 0; i < rows.length; i += size) chunks.push(rows.slice(i, i + size));
  return chunks;
}

export function TouchlineLeague(props: TouchlineLeagueProps) {
  const { standings, myEntryId, chunkSize, onSelect, isAdFree } = props;
  const [isDuel, setDuel] = useState(false);
  const { me, rival, rows } = touchlineLeagueRows(standings, myEntryId);
  const chunks = chunkRows(rows, chunkSize);

  const matchup =
    me && rival && onSelect ? <TouchlineMatchup me={me} rival={rival} onSelect={onSelect} /> : null;
  return (
    <YStack
      marginHorizontal="sm:-16px"
      data-testid="touchline-league"
      backgroundColor={touchline.ink}
    >
      <LeagueTitle {...props} />
      {matchup ? <LeagueTabs isDuel={isDuel} setDuel={setDuel} /> : null}
      {isDuel && matchup ? (
        <TouchlineTable
          rows={rows.filter((row) => row.isMe || row.id === rival?.entry)}
          onSelect={onSelect}
        />
      ) : (
        chunks.map((chunk, index) => (
          <YStack key={chunk[0]?.id}>
            {index > 0 ? (
              <AdSlot placement="leagues-row" minHeight={120} adFree={isAdFree} />
            ) : null}
            <TouchlineTable rows={chunk} onSelect={onSelect} />
          </YStack>
        ))
      )}
      {matchup}
      <FrankSummary {...props} />
    </YStack>
  );
}
