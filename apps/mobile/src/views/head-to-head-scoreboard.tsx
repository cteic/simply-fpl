import type { H2hPlayer, H2hSide } from '@simplyfpl/features/h2h';
import { Card, styled, Text, XStack, YStack } from '@simplyfpl/ui';

const ScoreNumber = styled(Text, {
  fontFamily: '$mono',
  fontSize: 30,
  fontWeight: '500',
  color: '$color',
});

const ScoreLabel = styled(Text, {
  fontFamily: '$body',
  fontSize: 10,
  fontWeight: '500',
  letterSpacing: '$10',
  textTransform: 'uppercase',
  color: '$colorSubtle',
  marginBottom: 4,
});

const ScoreSub = styled(Text, {
  fontFamily: '$body',
  fontSize: 11,
  color: '$colorMuted',
  marginTop: 2,
});

const DeltaBadge = styled(Text, {
  fontFamily: '$mono',
  fontSize: 14,
  fontWeight: '500',
  paddingHorizontal: 10,
  paddingVertical: 4,
  borderRadius: '$3',
  variants: {
    tone: {
      ahead: { color: '$positive', backgroundColor: '$positiveBg' },
      behind: { color: '$negative', backgroundColor: '$negativeBg' },
      level: { color: '$colorMuted', backgroundColor: '$border' },
    },
  } as const,
});

const SummaryDivider = styled(YStack, {
  height: 1,
  backgroundColor: '$border',
  marginVertical: 12,
});

const CapName = styled(Text, {
  fontFamily: '$body',
  fontSize: 13,
  fontWeight: '500',
  color: '$color',
});

const CapPoints = styled(Text, {
  fontFamily: '$mono',
  fontSize: 14,
  fontWeight: '500',
  color: '$color',
});

const CapMeta = styled(Text, {
  fontFamily: '$body',
  fontSize: 11,
  color: '$colorSubtle',
});

export function Scoreboard({
  you,
  them,
  scoreDelta,
}: {
  you: H2hSide;
  them: H2hSide;
  scoreDelta: number;
}) {
  let tone: 'ahead' | 'behind' | 'level' = 'level';
  if (scoreDelta > 0) tone = 'ahead';
  else if (scoreDelta < 0) tone = 'behind';

  let deltaLabel = 'Level';
  if (scoreDelta > 0) deltaLabel = `+${scoreDelta}`;
  else if (scoreDelta < 0) deltaLabel = `${scoreDelta}`;

  return (
    <Card paddingHorizontal={20} paddingVertical={16}>
      <XStack justifyContent="space-between" alignItems="center">
        <SideStat label="You" side={you} alignRight={false} />
        <DeltaBadge tone={tone}>{deltaLabel}</DeltaBadge>
        <SideStat label="Them" side={them} alignRight />
      </XStack>
      <SummaryDivider />
      <XStack justifyContent="space-between" alignItems="center">
        <CaptainCell side={you.captain} alignRight={false} />
        <ScoreLabel>Captains</ScoreLabel>
        <CaptainCell side={them.captain} alignRight />
      </XStack>
    </Card>
  );
}

function SideStat({
  label,
  side,
  alignRight,
}: {
  label: string;
  side: H2hSide;
  alignRight: boolean;
}) {
  return (
    <YStack alignItems={alignRight ? 'flex-end' : 'flex-start'} flex={1}>
      <ScoreLabel>{label}</ScoreLabel>
      <ScoreNumber>{side.netGwPoints}</ScoreNumber>
      <ScoreSub>
        {side.gwPoints} GW{side.transferCost > 0 ? ` · -${side.transferCost} hit` : ''}
      </ScoreSub>
      <ScoreSub>{side.teamName}</ScoreSub>
    </YStack>
  );
}

function CaptainCell({ side, alignRight }: { side: H2hPlayer | null; alignRight: boolean }) {
  if (side === null) {
    return (
      <YStack alignItems={alignRight ? 'flex-end' : 'flex-start'} flex={1}>
        <CapName>—</CapName>
      </YStack>
    );
  }
  return (
    <YStack alignItems={alignRight ? 'flex-end' : 'flex-start'} flex={1}>
      <CapName>{side.name}</CapName>
      <CapMeta>{side.teamShort}</CapMeta>
      <CapPoints>{side.effectivePoints} pts</CapPoints>
    </YStack>
  );
}
