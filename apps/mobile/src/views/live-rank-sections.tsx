import type { LiveBattle } from '@simplyfpl/features/live-battle';
import type { LiveSquadEvent, LiveSquadEventKind } from '@simplyfpl/types';
import {
  BenchDivider,
  CohortTable,
  LiveBattlePanel,
  LiveEventToast,
  NumberTicker,
  Pitch,
  PitchRow,
  Player,
  SectionHeader,
  StatTile,
  Text,
  XStack,
  YStack,
} from '@simplyfpl/ui';
import type { CohortTableRow, LiveEventTone } from '@simplyfpl/ui';

import type { PitchPlayer } from '@/views/live-rank-pitch-data';
import type { Tile } from '@/views/live-rank-tiles';

const EVENT_LABEL: Record<LiveSquadEventKind, string> = {
  goal: 'Goal',
  assist: 'Assist',
  bonus: 'Bonus',
  red_card: 'Red card',
  clean_sheet_lost: 'Clean sheet lost',
};

const EVENT_TONE: Record<LiveSquadEventKind, LiveEventTone> = {
  goal: 'positive',
  assist: 'positive',
  bonus: 'positive',
  red_card: 'negative',
  clean_sheet_lost: 'negative',
};

function eventDetail(event: LiveSquadEvent): string | undefined {
  if (event.onBench) return 'on your bench';
  if (event.isCaptain) return 'your captain';
  return undefined;
}

function eventPoints(event: LiveSquadEvent): string | undefined {
  if (event.pointsDelta === 0) return undefined;
  return event.pointsDelta > 0 ? `+${event.pointsDelta}` : `−${Math.abs(event.pointsDelta)}`;
}

function TileValue({ tile }: { tile: Tile }) {
  if (tile.tick !== null) {
    return (
      <NumberTicker
        value={tile.tick}
        format={(n) => n.toLocaleString()}
        fontFamily="$mono"
        fontSize={18}
        lineHeight={20}
        fontWeight="500"
        color="$color"
      />
    );
  }
  return (
    <Text
      fontFamily="$mono"
      fontSize={13}
      lineHeight={20}
      fontWeight="500"
      color="$color"
      numberOfLines={1}
    >
      {tile.value}
    </Text>
  );
}

export function StatTiles({ tiles }: { tiles: Tile[] }) {
  return (
    <XStack flexWrap="wrap" gap={6}>
      {tiles.map((tile) => (
        <StatTile
          key={tile.label}
          compact
          label={tile.label}
          tone={tile.tone}
          sub={tile.sub}
          pulseKey={tile.tick}
          value={<TileValue tile={tile} />}
        />
      ))}
    </XStack>
  );
}

function PitchPlayerView({ player: p, isBench }: { player: PitchPlayer; isBench: boolean }) {
  return (
    <Player
      dense
      name={p.name}
      detail={p.detail}
      position={p.position}
      badge={p.badge}
      badgeTone={p.badgeTone}
      kitUrl={p.kitUrl}
      kitUrl2x={p.kitUrl2x}
      ownershipPercent={p.ownershipPercent}
      accentColor={p.accentColor}
      {...(isBench ? { bench: true } : {})}
    />
  );
}

function ProvisionalBonusNote({ total }: { total: number }) {
  return (
    <Text fontFamily="$body" fontSize={10.5} color="$colorMuted" marginTop={8}>
      Includes provisional bonus (
      <Text fontFamily="$mono" fontSize={10.5} color="$colorMuted">
        +{total}b?
      </Text>
      ) — not yet confirmed by FPL
    </Text>
  );
}

export interface LivePitchProps {
  isReady: boolean;
  teamName: string;
  formation: string;
  currentGw: number | null;
  pitchRows: PitchPlayer[][];
  bench: PitchPlayer[];
  provisionalBonusTotal: number;
}

export function LivePitch(props: LivePitchProps) {
  const { isReady, teamName, formation, currentGw, pitchRows, bench, provisionalBonusTotal } =
    props;
  return (
    <YStack>
      <Pitch dense teamName={teamName} formation={formation} label={`GW${currentGw ?? '—'}`}>
        {isReady
          ? pitchRows.map((row, i) => (
              <PitchRow key={`row-${i}`} gap={2}>
                {row.map((p) => (
                  <PitchPlayerView key={p.key} player={p} isBench={false} />
                ))}
              </PitchRow>
            ))
          : null}
        {isReady && bench.length > 0 ? (
          <>
            <BenchDivider />
            <PitchRow gap={2}>
              {bench.map((p) => (
                <PitchPlayerView key={p.key} player={p} isBench />
              ))}
            </PitchRow>
          </>
        ) : null}
        {isReady && provisionalBonusTotal > 0 ? (
          <ProvisionalBonusNote total={provisionalBonusTotal} />
        ) : null}
      </Pitch>
    </YStack>
  );
}

export function CohortSection({ rows }: { rows: CohortTableRow[] }) {
  return (
    <YStack backgroundColor="$surface" paddingHorizontal={16} paddingVertical={12} gap={6}>
      <SectionHeader title="Cohort comparison" />
      {rows.length > 0 ? (
        <CohortTable
          rows={rows}
          footer="Live cohort data refreshes every 60s · more breakdowns coming soon"
        />
      ) : (
        <Text fontFamily="$body" fontSize={12.5} color="$colorMuted">
          Cohort benchmarks loading…
        </Text>
      )}
    </YStack>
  );
}

function toBattleRows(players: LiveBattle['gains']) {
  return players.map((p) => ({
    id: p.elementId,
    name: p.name,
    teamShort: p.teamShort,
    points: p.livePoints,
    rankImpact: p.rankImpact,
  }));
}

export function BattleSection({ battle }: { battle: LiveBattle | null }) {
  if (!(battle && battle.isLive && (battle.gains.length > 0 || battle.losses.length > 0))) {
    return null;
  }
  return (
    <LiveBattlePanel
      gains={toBattleRows(battle.gains)}
      losses={toBattleRows(battle.losses)}
      totalImpact={battle.totalImpact}
    />
  );
}

export function LiveEventToasts({ events, top }: { events: LiveSquadEvent[]; top: number }) {
  if (events.length === 0) return null;
  return (
    <YStack
      position="absolute"
      top={top}
      left={12}
      right={12}
      gap={6}
      zIndex={10}
      pointerEvents="none"
      testID="live-events"
    >
      {events.map((event) => (
        <LiveEventToast
          key={event.id}
          kind={EVENT_LABEL[event.kind]}
          title={event.playerName}
          detail={eventDetail(event)}
          points={eventPoints(event)}
          tone={EVENT_TONE[event.kind]}
        />
      ))}
    </YStack>
  );
}
