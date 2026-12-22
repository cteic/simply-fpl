'use client';

import { Fragment, useState } from 'react';

import { Text, XStack, YStack } from 'tamagui';

import { useTranslation } from '@simplyfpl/i18n';

import { touchline as ink } from '../../theme';
import { PitchRow } from './pitch';
import { TouchlineField } from './touchline-field';
import { TouchlineDetail, TouchlineTile } from './touchline-player';
import type { OwnershipFor, TouchlinePlayer } from './touchline-player';

interface TouchlinePitchProps<P extends TouchlinePlayer> {
  formation: string;
  pitchRows: readonly (readonly P[])[];
  bench: readonly P[];
  list?: boolean;
  pitchNote?: string | undefined;
  benchNote?: string | undefined;
  ownershipFor?: OwnershipFor;
  onSelect?: (player: P) => void;
  onWhatIf?: (player: P) => void;
}

function BenchHeading({ benchNote }: { benchNote?: string | undefined }) {
  const { t } = useTranslation();
  return (
    <XStack alignItems="center" justifyContent="space-between" gap={8}>
      <Text fontFamily="body" fontWeight="700" color={ink.pale} fontSize={13}>
        {t('pitch.bench_divider')}
      </Text>
      {benchNote ? (
        <Text
          fontFamily="body"
          fontWeight="700"
          fontSize={13}
          color={ink.mint}
          flexShrink={1}
          textAlign="right"
        >
          {benchNote}
        </Text>
      ) : null}
    </XStack>
  );
}

function usePitchRow<P extends TouchlinePlayer>({
  list = false,
  ownershipFor,
  onSelect,
  onWhatIf,
}: TouchlinePitchProps<P>) {
  const [selectedKey, setSelectedKey] = useState<number | null>(null);

  function toggle(player: P) {
    if (onSelect) {
      onSelect(player);
      return;
    }
    setSelectedKey((previous) => (previous === player.key ? null : player.key));
  }

  return function row(players: readonly P[], isBench: boolean) {
    const first = players[0];
    if (!first) return null;
    const selected = players.find((p) => p.key === selectedKey);
    return (
      <Fragment key={first.key}>
        <PitchRow gap={list ? 0 : 4} flexWrap="nowrap">
          {players.map((p) => (
            <TouchlineTile
              key={p.key}
              player={p}
              list={list}
              bench={isBench}
              ownershipFor={ownershipFor}
              selected={p.key === selectedKey}
              onPress={() => toggle(p)}
            />
          ))}
        </PitchRow>
        {selected ? (
          <TouchlineDetail
            player={selected}
            ownershipFor={ownershipFor}
            onWhatIf={!isBench && onWhatIf ? () => onWhatIf(selected) : undefined}
          />
        ) : null}
      </Fragment>
    );
  };
}

/** All gameweek numbers, including multiplier effects, come from the live squad. */
export function TouchlinePitch<P extends TouchlinePlayer>(props: TouchlinePitchProps<P>) {
  const { formation, pitchRows, bench, list, pitchNote, benchNote } = props;
  const row = usePitchRow(props);
  return (
    <YStack backgroundColor={ink.night} testID={list ? 'touchline-list' : 'touchline-pitch'}>
      {list ? (
        pitchRows.flat().map((p) => row([p], false))
      ) : (
        <TouchlineField formation={formation} pitchNote={pitchNote}>
          {pitchRows.map((players) => row(players, false))}
        </TouchlineField>
      )}
      {bench.length ? (
        <YStack padding={7} gap={5} borderTopWidth={1} borderColor="overlay5">
          <BenchHeading benchNote={benchNote} />
          {list ? bench.map((p) => row([p], true)) : row(bench, true)}
        </YStack>
      ) : null}
    </YStack>
  );
}
