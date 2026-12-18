'use client';

import { useState } from 'react';

import { whatIf } from '@simplyfpl/features';
import type { BonusPrediction, RankForPoints } from '@simplyfpl/fpl-client';
import type { WhatIfCandidateOption } from '@simplyfpl/ui';

import type { LivePitchColumnProps } from './live-pitch-column';
import type { LiveRankReady, WhatIfType } from './live-rank-types';

type WhatIfSimulation = ReturnType<typeof whatIf.useWhatIfSimulation>;

export type LiveRankWhatIfProps = Pick<
  LivePitchColumnProps,
  | 'onWhatIf'
  | 'whatIfOpen'
  | 'whatIfRequestId'
  | 'whatIfType'
  | 'whatIfCandidates'
  | 'whatIfActiveId'
  | 'whatIfSimulatedPoints'
  | 'whatIfDeltaPoints'
  | 'whatIfDeltaRank'
  | 'whatIfTransferSearch'
  | 'onTransferSearchChange'
  | 'onSelectCandidate'
  | 'onWhatIfReset'
  | 'onWhatIfClose'
>;

export interface UseLiveRankWhatIfInput {
  ready: LiveRankReady | null;
  livePoints: number;
  avgEntryScore: number;
  /** The bonus `livePoints` counts, so the simulated score counts it too. */
  bonusMap: Map<number, BonusPrediction>;
  /** The live-rank estimator, so the rank change matches the rank on screen. */
  rankForPoints: RankForPoints | null;
}

function captainSwapCandidatesFor(ready: LiveRankReady | null): WhatIfCandidateOption[] {
  if (!ready) return [];
  const { picks, bootstrap, liveGw } = ready;
  return picks.picks
    .filter((p) => p.position <= 11 && !p.is_captain)
    .map((p) => {
      const player = bootstrap.elements.find((e) => e.id === p.element);
      const live = liveGw.elements.find((e) => e.id === p.element);
      return {
        id: p.element,
        name: player?.web_name ?? '?',
        livePoints: live?.stats.total_points ?? 0,
      };
    })
    .sort((a, b) => b.livePoints - a.livePoints);
}

function transferCandidatesFor(
  ready: LiveRankReady | null,
  whatIfFromId: number | null
): WhatIfCandidateOption[] {
  if (!ready || whatIfFromId === null) return [];
  const { picks, bootstrap, liveGw } = ready;
  const fromPlayer = bootstrap.elements.find((e) => e.id === whatIfFromId);
  if (!fromPlayer) return [];
  const position = fromPlayer.element_type;
  const positionShort = ['', 'GK', 'DEF', 'MID', 'FWD'][position] ?? '';
  const existingIds = new Set(picks.picks.map((p) => p.element));
  return bootstrap.elements
    .filter((e) => e.element_type === position && !existingIds.has(e.id))
    .map((e) => {
      const live = liveGw.elements.find((le) => le.id === e.id);
      return {
        id: e.id,
        name: e.web_name,
        livePoints: live?.stats.total_points ?? 0,
        positionShort,
      };
    })
    .sort((a, b) => b.livePoints - a.livePoints)
    .slice(0, 40);
}

export function simulationInputFor({
  ready,
  livePoints,
  avgEntryScore,
  bonusMap,
  rankForPoints,
}: UseLiveRankWhatIfInput) {
  return {
    picks: ready ? ready.picks : null,
    liveGw: ready ? ready.liveGw : null,
    bootstrap: ready ? ready.bootstrap : null,
    preGwRank: ready ? (ready.entry.summary_overall_rank ?? 0) : 0,
    currentLivePoints: livePoints,
    avgEntryScore,
    bonusMap,
    rankForPoints,
  };
}

function simulationResultProps(whatIfSim: WhatIfSimulation) {
  return {
    whatIfActiveId: whatIfSim.activeSwap?.to ?? null,
    whatIfSimulatedPoints: whatIfSim.result?.newLivePoints ?? null,
    whatIfDeltaPoints: whatIfSim.result?.deltaPoints ?? null,
    whatIfDeltaRank: whatIfSim.result?.deltaRank ?? null,
  };
}

export function useLiveRankWhatIf(input: UseLiveRankWhatIfInput): LiveRankWhatIfProps {
  const { ready } = input;
  const [isWhatIfOpen, setIsWhatIfOpen] = useState(false);
  const [whatIfRequestId, setWhatIfRequestId] = useState(0);
  const [whatIfFromId, setWhatIfFromId] = useState<number | null>(null);
  const [whatIfType, setWhatIfType] = useState<WhatIfType>('captain');
  const [whatIfTransferSearch, setWhatIfTransferSearch] = useState('');
  const whatIfSim = whatIf.useWhatIfSimulation(simulationInputFor(input));

  const whatIfCandidates =
    whatIfType === 'captain'
      ? captainSwapCandidatesFor(ready)
      : transferCandidatesFor(ready, whatIfFromId);

  function openWhatIf(type: WhatIfType, fromId: number) {
    setWhatIfType(type);
    setWhatIfFromId(fromId);
    setIsWhatIfOpen(true);
    setWhatIfRequestId((id) => id + 1);
    setWhatIfTransferSearch('');
    whatIfSim.reset();
  }

  function closeWhatIf() {
    setIsWhatIfOpen(false);
    setWhatIfFromId(null);
    whatIfSim.reset();
  }

  return {
    onWhatIf: openWhatIf,
    whatIfOpen: isWhatIfOpen,
    whatIfRequestId,
    whatIfType,
    whatIfCandidates,
    ...simulationResultProps(whatIfSim),
    whatIfTransferSearch,
    onTransferSearchChange: setWhatIfTransferSearch,
    onSelectCandidate: (id) => {
      if (whatIfFromId !== null) {
        whatIfSim.simulate({ type: whatIfType, from: whatIfFromId, to: id });
      }
    },
    onWhatIfReset: whatIfSim.reset,
    onWhatIfClose: closeWhatIf,
  };
}
