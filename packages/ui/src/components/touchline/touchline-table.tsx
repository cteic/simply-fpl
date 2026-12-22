'use client';

import { Text, XStack, YStack } from 'tamagui';

import { formatNumber, useTranslation } from '@simplyfpl/i18n';

import { touchline as color } from '../../theme';
import { Artwork } from './artwork';

export interface TouchlineRow {
  id: number;
  rank: number;
  team: string;
  manager?: string | undefined;
  gw: number | null;
  total: number;
  movement?: number | undefined;
  gap?: number | undefined;
  isMe: boolean;
}

interface TableProps {
  rows: readonly TouchlineRow[];
  onSelect?: ((id: number) => void) | undefined;
}

function Movement({ value, isMe }: { value: number | undefined; isMe: boolean }) {
  if (!value) return null;
  const tint = value > 0 ? color.mint : color.paper;
  return (
    <Text fontSize={10} color={isMe ? color.ink : tint}>
      {value > 0 ? '▲' : '▼'}
    </Text>
  );
}

function Numbers({ row }: { row: TouchlineRow }) {
  const { locale } = useTranslation();
  const fg = row.isMe ? color.night : color.snow;
  let gap = '–';
  if (!row.isMe && row.gap !== undefined) {
    const sign = row.gap > 0 ? '+' : '';
    gap = sign + formatNumber(row.gap, locale);
  }

  return (
    <>
      <Text
        width="11%"
        fontFamily="mono"
        fontSize={13}
        color={row.isMe ? fg : color.mint}
        textAlign="right"
      >
        {row.gw ?? '–'}
      </Text>
      <Text
        width="20%"
        fontFamily="mono"
        fontSize={13}
        color={row.isMe ? fg : color.gold}
        textAlign="right"
      >
        {formatNumber(row.total, locale)}
      </Text>
      <Text width="16%" fontFamily="mono" fontSize={12} color={fg} textAlign="right">
        {gap}
      </Text>
    </>
  );
}

function LeagueLine({ row, onSelect }: { row: TouchlineRow; onSelect: TableProps['onSelect'] }) {
  const fg = row.isMe ? color.night : color.snow;
  const action =
    !row.isMe && onSelect
      ? {
          render: 'button' as const,
          role: 'button' as const,
          onPress: () => onSelect(row.id),
          cursor: 'pointer' as const,
        }
      : {};
  return (
    <XStack
      {...action}
      alignItems="center"
      width="100%"
      minHeight={44}
      paddingHorizontal={8}
      paddingVertical={7}
      backgroundColor={row.isMe ? color.gold : 'transparent'}
      borderBottomWidth={1}
      borderColor={color.slate}
      gap={3}
    >
      <XStack width="12%" alignItems="center" gap={2} flexWrap="wrap">
        <Text fontFamily="mono" fontSize={13} color={fg}>
          {row.rank}
        </Text>
        <Movement value={row.movement} isMe={row.isMe} />
      </XStack>
      <YStack flex={1} minWidth={0}>
        <Text numberOfLines={1} fontSize={14} fontWeight="700" textAlign="left" color={fg}>
          {row.team}
        </Text>
        {row.manager ? (
          <Text
            numberOfLines={1}
            fontSize={11}
            textAlign="left"
            color={row.isMe ? color.ink : color.pale}
          >
            {row.manager}
          </Text>
        ) : null}
      </YStack>
      <Numbers row={row} />
    </XStack>
  );
}

export function TouchlineTable({ rows, onSelect }: TableProps) {
  const { t } = useTranslation();
  return (
    <YStack
      width="100%"
      position="relative"
      zIndex={0}
      backgroundColor={color.night}
      overflow="hidden"
    >
      <Artwork name="ground" />
      <YStack backgroundColor={color.night + '88'}>
        <XStack
          backgroundColor={color.ink}
          paddingHorizontal={8}
          paddingVertical={9}
          alignItems="center"
          gap={3}
        >
          <Text width="12%" fontWeight="700" fontSize={12} color={color.cream}>
            #
          </Text>
          <Text flex={1} fontWeight="700" fontSize={12} color={color.cream}>
            {t('touchline.team')}
          </Text>
          <Text width="11%" textAlign="right" fontWeight="700" fontSize={12} color={color.cream}>
            {t('league_table.col_gw')}
          </Text>
          <Text width="20%" textAlign="right" fontWeight="700" fontSize={12} color={color.cream}>
            {t('touchline.total')}
          </Text>
          <Text width="16%" textAlign="right" fontWeight="700" fontSize={12} color={color.cream}>
            {t('touchline.gap')}
          </Text>
        </XStack>
        {rows.map((row) => (
          <LeagueLine key={row.id} row={row} onSelect={onSelect} />
        ))}
      </YStack>
    </YStack>
  );
}
