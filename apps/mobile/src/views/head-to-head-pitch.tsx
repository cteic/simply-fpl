import { useThemeName } from 'tamagui';

import type { H2hPlayer, H2hPosition, H2hSide } from '@simplyfpl/features/h2h';
import { getClubColor, getKitUrl } from '@simplyfpl/fpl-client';
import {
  BenchDivider,
  Pitch,
  PitchRow,
  Player,
  TouchlinePitch,
  TouchlineTitle,
  YStack,
} from '@simplyfpl/ui';
import type { ShirtKind } from '@simplyfpl/ui';

const POSITION_TO_SHIRT: Record<H2hPosition, ShirtKind> = {
  gk: 'gk',
  def: 'def',
  mid: 'mid',
  fwd: 'fwd',
};

function kitProps(player: H2hPlayer): {
  kitUrl: string | undefined;
  kitUrl2x: string | undefined;
} {
  if (player.teamCode <= 0) return { kitUrl: undefined, kitUrl2x: undefined };
  const isGoalkeeper = player.position === 'gk';
  return {
    kitUrl: getKitUrl(player.teamCode, { isGoalkeeper }),
    kitUrl2x: getKitUrl(player.teamCode, { isGoalkeeper, size: 220 }),
  };
}

function pickBadgeTone(player: H2hPlayer): 'default' | 'hot' | 'captain' | 'tbp' {
  if (player.minutes === 0) return 'tbp';
  if (player.isCaptain) return 'captain';
  if (player.effectivePoints >= 10) return 'hot';
  return 'default';
}

function groupXiByPosition(xi: H2hPlayer[]): Record<H2hPosition, H2hPlayer[]> {
  const grouped: Record<H2hPosition, H2hPlayer[]> = { gk: [], def: [], mid: [], fwd: [] };
  for (const player of xi) grouped[player.position].push(player);
  return grouped;
}

function XiPlayer({ player: p }: { player: H2hPlayer }) {
  const kit = kitProps(p);
  return (
    <Player
      name={p.isCaptain ? `${p.name} (C)` : p.name}
      detail={p.minutes === 0 ? `${p.teamShort} · TBP` : p.teamShort}
      position={POSITION_TO_SHIRT[p.position]}
      badge={p.minutes === 0 ? '–' : String(p.effectivePoints)}
      badgeTone={pickBadgeTone(p)}
      kitUrl={kit.kitUrl}
      kitUrl2x={kit.kitUrl2x}
      accentColor={getClubColor(p.teamShort)}
      compact
    />
  );
}

function BenchPlayer({ player: p }: { player: H2hPlayer }) {
  const kit = kitProps(p);
  return (
    <Player
      name={p.name}
      detail={p.teamShort}
      position={POSITION_TO_SHIRT[p.position]}
      badge={String(p.rawPoints)}
      badgeTone="bench"
      bench
      kitUrl={kit.kitUrl}
      kitUrl2x={kit.kitUrl2x}
      accentColor={getClubColor(p.teamShort)}
      compact
    />
  );
}

function toTouchlinePlayer(p: H2hPlayer, isBench: boolean) {
  const xiPoints = p.minutes === 0 ? '–' : String(p.effectivePoints);
  return {
    key: p.id,
    name: p.name,
    isCaptain: p.isCaptain,
    position: POSITION_TO_SHIRT[p.position],
    badge: isBench ? String(p.rawPoints) : xiPoints,
    detail: p.minutes === 0 ? `${p.teamShort} · TBP` : p.teamShort,
  };
}

export function PitchSide({ side, label }: { side: H2hSide; label: string }) {
  const grouped = groupXiByPosition(side.xi);
  const rows: H2hPlayer[][] = [grouped.gk, grouped.def, grouped.mid, grouped.fwd];

  const isTouchline = useThemeName() === 'touchline';
  if (isTouchline) {
    return (
      <YStack marginHorizontal={-12}>
        <TouchlineTitle title={side.teamName} meta={label} />
        <TouchlinePitch
          formation={side.formation}
          pitchRows={rows.map((row) => row.map((p) => toTouchlinePlayer(p, false)))}
          bench={side.bench.map((p) => toTouchlinePlayer(p, true))}
        />
      </YStack>
    );
  }
  return (
    <Pitch teamName={`${label} · ${side.teamName}`} formation={side.formation}>
      {rows.map((row, i) =>
        row.length === 0 ? null : (
          <PitchRow key={`row-${i}`} gap={6}>
            {row.map((p) => (
              <XiPlayer key={p.id} player={p} />
            ))}
          </PitchRow>
        )
      )}
      {side.bench.length > 0 ? (
        <>
          <BenchDivider />
          <PitchRow gap={6}>
            {side.bench.map((p) => (
              <BenchPlayer key={p.id} player={p} />
            ))}
          </PitchRow>
        </>
      ) : null}
    </Pitch>
  );
}
