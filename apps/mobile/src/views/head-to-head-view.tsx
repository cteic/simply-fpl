import { useState } from 'react';

import { useLocalSearchParams, useRouter } from 'expo-router';

import { useThemeName } from 'tamagui';

import { h2h } from '@simplyfpl/features';
import type { H2hPlayer, H2hResult } from '@simplyfpl/features/h2h';
import { getCurrentGameweek, parseEntryId } from '@simplyfpl/fpl-client';
import { useTranslation } from '@simplyfpl/i18n';
import {
  Button,
  Card,
  FNote,
  Input,
  PageHeader,
  SectionHeader,
  styled,
  Text,
  TouchlineFrank,
  TouchlineTitle,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { Screen } from '@/components/screen';
import { useSavedEntryId } from '@/lib/saved-team';
import { useBootstrap, useEntry, useEntryPicks, useLiveGameweek } from '@/queries/fpl';
import { PitchSide } from '@/views/head-to-head-pitch';
import { Scoreboard } from '@/views/head-to-head-scoreboard';

const { computeH2h } = h2h;

function parseParam(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return null;
  return parsed;
}

interface PickTeamsFormProps {
  savedId: number | null;
  onSubmit: (entries: { you: number; them: number }) => void;
}

function PickTeamsForm({ savedId, onSubmit }: PickTeamsFormProps) {
  const [yourInput, setYourInput] = useState('');
  const [theirInput, setTheirInput] = useState('');

  return (
    <Card paddingHorizontal={20} paddingVertical={20}>
      <SectionHeader title="Pick two teams" />
      <YStack gap={10} marginTop={4}>
        <Input
          value={yourInput}
          onChangeText={setYourInput}
          placeholder={savedId ? `Your team (${savedId})` : 'Your team ID'}
          keyboardType="number-pad"
          backgroundColor="background"
          borderColor="borderStrong"
        />
        <Input
          value={theirInput}
          onChangeText={setTheirInput}
          placeholder="Rival team ID"
          keyboardType="number-pad"
          backgroundColor="background"
          borderColor="borderStrong"
        />
        <XStack>
          <Button
            tone="primary"
            size="md"
            onPress={() => {
              const you = parseEntryId(yourInput) ?? savedId;
              const them = parseEntryId(theirInput);
              if (you !== null && them !== null && you !== them) {
                onSubmit({ you, them });
              }
            }}
          >
            Compare
          </Button>
        </XStack>
      </YStack>
    </Card>
  );
}

export function HeadToHeadView() {
  const params = useLocalSearchParams<{ you?: string; them?: string }>();
  const { entryId: savedId } = useSavedEntryId();

  const paramYou = parseParam(params.you);
  const paramThem = parseParam(params.them);

  const [submitted, setSubmitted] = useState<{ you: number; them: number } | null>(null);

  const yourEntryId = submitted?.you ?? paramYou ?? savedId;
  const theirEntryId = submitted?.them ?? paramThem;

  if (yourEntryId === null || theirEntryId === null || yourEntryId === theirEntryId) {
    return (
      <Screen testID="screen-h2h" topInset>
        <PageHeader
          compact
          tone="stadium"
          title="Head to Head"
          meta="Compare your live gameweek against any rival"
        />
        <PickTeamsForm savedId={savedId} onSubmit={setSubmitted} />
        <FNote>Open a mini-league and tap a rival to jump straight into a head-to-head.</FNote>
      </Screen>
    );
  }

  return <HeadToHeadInner yourEntryId={yourEntryId} theirEntryId={theirEntryId} />;
}

function useH2hResult(yourEntryId: number, theirEntryId: number) {
  const { data: bootstrap } = useBootstrap();
  const currentGw = bootstrap ? getCurrentGameweek(bootstrap) : null;
  const { data: yourEntry, isLoading: isYourLoading } = useEntry(yourEntryId);
  const { data: theirEntry, isLoading: isTheirLoading } = useEntry(theirEntryId);
  const { data: yourPicks } = useEntryPicks(yourEntryId, currentGw);
  const { data: theirPicks } = useEntryPicks(theirEntryId, currentGw);
  const { data: liveGw } = useLiveGameweek(currentGw);

  const ready = yourEntry && theirEntry && yourPicks && theirPicks && bootstrap && liveGw;
  const result: H2hResult | null = ready
    ? computeH2h({ yourEntry, theirEntry, yourPicks, theirPicks, bootstrap, liveGw })
    : null;

  return { result, currentGw, isLoading: isYourLoading || isTheirLoading };
}

function HeadToHeadInner({
  yourEntryId,
  theirEntryId,
}: {
  yourEntryId: number;
  theirEntryId: number;
}) {
  const { result, currentGw, isLoading } = useH2hResult(yourEntryId, theirEntryId);

  if (isLoading || !result) {
    return (
      <Screen testID="screen-h2h" topInset>
        <PageHeader compact tone="stadium" title="Head to Head" meta="Loading…" />
      </Screen>
    );
  }

  const { you, them, differentialYou, differentialThem, commonPicks } = result;

  return (
    <Screen testID="screen-h2h" topInset>
      <MatchSummary result={result} currentGw={currentGw} />
      <PitchSide side={you} label="You" />
      <PitchSide side={them} label="Them" />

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

      <FNote>Live GW points refresh every 60s. Bonus shown is provisional until confirmed.</FNote>
    </Screen>
  );
}

function MatchSummary({ result, currentGw }: { result: H2hResult; currentGw: number | null }) {
  const isTouchline = useThemeName() === 'touchline';
  const router = useRouter();
  const { t } = useTranslation();
  const { you, them, scoreDelta } = result;
  const meta = `${you.managerName || you.teamName} vs ${them.managerName || them.teamName} · GW${currentGw ?? '—'}`;
  const scoreboard = <Scoreboard you={you} them={them} scoreDelta={scoreDelta} />;
  if (!isTouchline) {
    return (
      <>
        <PageHeader compact tone="stadium" title="Head to Head" meta={meta} />
        {scoreboard}
      </>
    );
  }
  const gap = Math.abs(scoreDelta);
  const direction = scoreDelta > 0 ? 'clear of' : 'behind';
  const note =
    gap === 0
      ? `Level with ${them.teamName} this gameweek.`
      : `${gap} ${direction} ${them.teamName} this gameweek. That's after transfer hits.`;
  return (
    <YStack marginHorizontal={-12} marginTop={-6} gap={6}>
      <TouchlineTitle title={t('h2h.title')} meta={meta} />
      {scoreboard}
      <TouchlineFrank
        note={note}
        celebrate={scoreDelta > 0}
        onPress={() => router.navigate('/frank')}
      />
    </YStack>
  );
}

const RowBox = styled(XStack, {
  paddingHorizontal: 16,
  paddingVertical: 9,
  alignItems: 'center',
  borderBottomWidth: 1,
  borderBottomColor: 'border',
  variants: {
    last: { true: { borderBottomWidth: 0 } },
  } as const,
});

const RowName = styled(Text, {
  flex: 1,
  fontFamily: 'body',
  fontSize: 12.5,
  fontWeight: '500',
  color: 'color',
});

const RowMeta = styled(Text, {
  fontFamily: 'body',
  fontSize: 11,
  color: 'colorSubtle',
  marginLeft: 8,
});

const RowPts = styled(Text, {
  fontFamily: 'mono',
  fontSize: 12.5,
  fontWeight: '500',
  color: 'color',
  marginLeft: 12,
});

function PlayerRow({ player, last }: { player: H2hPlayer; last: boolean }) {
  return (
    <RowBox last={last}>
      <RowName>{player.name}</RowName>
      <RowMeta>{player.teamShort}</RowMeta>
      <RowPts>{player.effectivePoints}</RowPts>
    </RowBox>
  );
}

function DifferentialBlock({
  title,
  players,
  empty,
}: {
  title: string;
  players: H2hPlayer[];
  empty: string;
}) {
  if (players.length === 0 && !empty) return null;
  return (
    <Card>
      <YStack paddingHorizontal={16} paddingTop={14} paddingBottom={8}>
        <SectionHeader title={title} />
      </YStack>
      {players.length === 0 ? (
        <YStack paddingHorizontal={16} paddingVertical={12}>
          <Text fontFamily="body" fontSize={12} color="colorSubtle">
            {empty}
          </Text>
        </YStack>
      ) : (
        <YStack>
          {players.map((p, idx) => (
            <PlayerRow key={p.id} player={p} last={idx === players.length - 1} />
          ))}
        </YStack>
      )}
    </Card>
  );
}

function CommonBlock({ players }: { players: H2hPlayer[] }) {
  if (players.length === 0) return null;
  return (
    <Card>
      <YStack paddingHorizontal={16} paddingTop={14} paddingBottom={8}>
        <SectionHeader title={`Both have (${players.length})`} />
      </YStack>
      <YStack>
        {players.map((p, idx) => (
          <PlayerRow key={p.id} player={p} last={idx === players.length - 1} />
        ))}
      </YStack>
    </Card>
  );
}
