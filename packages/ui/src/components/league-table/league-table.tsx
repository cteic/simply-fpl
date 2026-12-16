'use client';

import { styled, Text, XStack, YStack } from 'tamagui';

import { t } from '@simplyfpl/i18n';

import { ROW_PADDING_X, YOU_ROW_INSET } from './league-table-layout';

const TableRoot = styled(YStack, {
  width: '100%',
});

const HeaderRow = styled(XStack, {
  paddingHorizontal: 16,
  paddingVertical: 10,
  borderBottomWidth: 1,
  borderBottomColor: '$border',
});

const HeaderCell = styled(Text, {
  fontFamily: '$body',
  fontSize: 9.5,
  fontWeight: '600',
  textTransform: 'uppercase',
  letterSpacing: '$10',
  color: '$colorSubtle',
});

const Row = styled(XStack, {
  paddingHorizontal: ROW_PADDING_X,
  paddingVertical: 10,
  alignItems: 'center',
  borderBottomWidth: 1,
  borderBottomColor: '$border',
  cursor: 'pointer',
  transition: 'fast',
  hoverStyle: { backgroundColor: '$background' },
  variants: {
    you: {
      true: {
        backgroundColor: '$brandBg',
        ...YOU_ROW_INSET,
        borderLeftColor: '$brand',
        hoverStyle: { backgroundColor: '$brandBg' },
      },
    },
    last: {
      true: { borderBottomWidth: 0 },
    },
  } as const,
});

const Position = styled(Text, {
  fontFamily: '$mono',
  fontSize: 11,
  color: '$colorSubtle',
});

const Manager = styled(Text, {
  fontFamily: '$body',
  fontSize: 12,
  fontWeight: '500',
  letterSpacing: '$5',
  color: '$color',
});

const TeamName = styled(Text, {
  fontFamily: '$body',
  fontSize: 10.5,
  color: '$colorSubtle',
  marginTop: 1,
});

const YouTag = styled(Text, {
  alignSelf: 'flex-start',
  fontFamily: '$body',
  fontSize: 9,
  fontWeight: '600',
  textTransform: 'uppercase',
  letterSpacing: '$8',
  color: '#FFFFFF',
  backgroundColor: '$brand',
  paddingHorizontal: 5,
  paddingVertical: 2,
  borderRadius: 3,
  marginLeft: 5,
});

const MonoCell = styled(Text, {
  fontFamily: '$mono',
  fontSize: 12.5,
  color: '$color',
  textAlign: 'right',
  variants: {
    look: {
      muted: { color: '$colorMuted' },
      strong: { fontWeight: '500' },
      amber: { color: '$warning' },
      subtle: { color: '$colorSubtle' },
    },
  } as const,
});

export interface LeagueTableRow {
  position: number;
  managerName: string;
  teamName?: string;
  isYou?: boolean;
  entryId?: number;
  gwScore: number | string;
  totalPoints: number | string;
}

interface LeagueTableProps {
  rows: LeagueTableRow[];
  onRowClick?: (entryId: number) => void;
}

interface LeagueTableBodyRowProps {
  row: LeagueTableRow;
  isLast: boolean;
  onRowClick: ((entryId: number) => void) | undefined;
}

function LeagueTableBodyRow({ row, isLast, onRowClick }: LeagueTableBodyRowProps) {
  const canClick = onRowClick !== undefined && row.entryId !== undefined && !row.isYou;
  return (
    <Row
      you={row.isYou}
      last={isLast}
      onPress={
        canClick
          ? () => {
              if (row.entryId !== undefined) onRowClick(row.entryId);
            }
          : undefined
      }
    >
      <YStack width={28}>
        <Position>{row.position}</Position>
      </YStack>
      <YStack flex={1}>
        <XStack alignItems="center">
          <Manager>{row.managerName}</Manager>
          {row.isYou ? <YouTag>{t('shared.you')}</YouTag> : null}
        </XStack>
        {row.teamName ? <TeamName>{row.teamName}</TeamName> : null}
      </YStack>
      <YStack width={50} alignItems="flex-end">
        <MonoCell look="muted">{row.gwScore}</MonoCell>
      </YStack>
      <YStack width={70} alignItems="flex-end">
        <MonoCell look="strong">{row.totalPoints}</MonoCell>
      </YStack>
    </Row>
  );
}

export function LeagueTable({ rows, onRowClick }: LeagueTableProps) {
  return (
    <TableRoot>
      <HeaderRow>
        <YStack width={28}>
          <HeaderCell>#</HeaderCell>
        </YStack>
        <YStack flex={1}>
          <HeaderCell>{t('league_table.col_manager')}</HeaderCell>
        </YStack>
        <YStack width={50} alignItems="flex-end">
          <HeaderCell>{t('league_table.col_gw')}</HeaderCell>
        </YStack>
        <YStack width={70} alignItems="flex-end">
          <HeaderCell>{t('shared.pts')}</HeaderCell>
        </YStack>
      </HeaderRow>
      {rows.map((row, idx) => (
        <LeagueTableBodyRow
          key={`${row.position}-${row.managerName}`}
          row={row}
          isLast={idx === rows.length - 1}
          onRowClick={onRowClick}
        />
      ))}
    </TableRoot>
  );
}
