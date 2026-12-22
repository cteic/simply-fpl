'use client';

import { useEffect, useRef } from 'react';

import { useThemeName } from 'tamagui';

import type { CohortSnapshotPayload } from '@simplyfpl/features/cohorts';
import { t } from '@simplyfpl/i18n';
import {
  BenchDivider,
  Pitch,
  PitchField,
  PitchRow,
  Player,
  Text,
  WhatIfPanel,
} from '@simplyfpl/ui';
import type { WhatIfCandidateOption } from '@simplyfpl/ui';

import type { LivePitchPlayer } from './live-pitch';
import { OwnershipToggle, usePitchOwnership } from './live-pitch-ownership';
import type { OwnershipLookup } from './live-pitch-ownership';
import type { TouchlineScoreProps } from './touchline-score';
import { TouchlineTeam } from './touchline-team';

export interface LivePitchColumnProps {
  teamName: string;
  formation: string;
  label: string;
  pitchRows: LivePitchPlayer[][];
  bench: LivePitchPlayer[];
  top10kPayload: CohortSnapshotPayload | undefined;
  provisionalBonusTotal: number;
  onWhatIf: (type: 'captain' | 'transfer', fromId: number) => void;
  whatIfOpen: boolean;
  /** Increments on every What if? press, so a repeat press scrolls the panel back into view. */
  whatIfRequestId: number;
  whatIfType: 'captain' | 'transfer';
  whatIfCandidates: WhatIfCandidateOption[];
  whatIfActiveId: number | null;
  whatIfSimulatedPoints: number | null;
  whatIfDeltaPoints: number | null;
  whatIfDeltaRank: number | null;
  whatIfTransferSearch: string;
  onTransferSearchChange: (s: string) => void;
  onSelectCandidate: (id: number) => void;
  onWhatIfReset: () => void;
  onWhatIfClose: () => void;
}

interface PitchPlayersProps {
  pitchRows: LivePitchPlayer[][];
  bench: LivePitchPlayer[];
  ownershipFor: OwnershipLookup;
  onWhatIf: (type: 'captain' | 'transfer', fromId: number) => void;
}

function PitchPlayers({ pitchRows, bench, ownershipFor, onWhatIf }: PitchPlayersProps) {
  return (
    <PitchField>
      {pitchRows.map((row, i) => (
        <PitchRow key={`row-${i}`}>
          {row.map((p) => {
            const own = ownershipFor(p.key, p.ownershipPercent);
            return (
              <Player
                key={p.key}
                name={p.name}
                detail={p.detail}
                position={p.position}
                badge={p.badge}
                badgeTone={p.badgeTone}
                kitUrl={p.kitUrl}
                kitUrl2x={p.kitUrl2x}
                ownershipPercent={own.ownershipPercent}
                ownershipPartial={own.ownershipPartial}
                accentColor={p.accentColor}
                defcon={p.defcon}
                onPitch
                onWhatIf={() => onWhatIf(p.isCaptain ? 'captain' : 'transfer', p.key)}
              />
            );
          })}
        </PitchRow>
      ))}
      {bench.length > 0 ? <BenchPlayers bench={bench} ownershipFor={ownershipFor} /> : null}
    </PitchField>
  );
}

function BenchPlayers({
  bench,
  ownershipFor,
}: {
  bench: LivePitchPlayer[];
  ownershipFor: OwnershipLookup;
}) {
  return (
    <>
      <BenchDivider onPitch />
      <PitchRow>
        {bench.map((p) => {
          const own = ownershipFor(p.key, p.ownershipPercent);
          return (
            <Player
              key={p.key}
              name={p.name}
              detail={p.detail}
              position={p.position}
              badge={p.badge}
              badgeTone={p.badgeTone}
              kitUrl={p.kitUrl}
              kitUrl2x={p.kitUrl2x}
              ownershipPercent={own.ownershipPercent}
              ownershipPartial={own.ownershipPartial}
              accentColor={p.accentColor}
              onPitch
              bench
            />
          );
        })}
      </PitchRow>
    </>
  );
}

function ProvisionalBonusNote({ provisionalBonusTotal }: { provisionalBonusTotal: number }) {
  return (
    <Text
      fontFamily="body"
      fontSize={10.5}
      color="colorMuted"
      marginTop={8}
      aria-label={t('live_rank.provisional_bonus_aria')}
    >
      Includes provisional bonus (
      <Text fontFamily="mono" fontSize={10.5} color="colorMuted">
        +{provisionalBonusTotal}b?
      </Text>
      ) — not yet confirmed by FPL
    </Text>
  );
}

type LivePitchWhatIfProps = Pick<
  LivePitchColumnProps,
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

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function LivePitchWhatIf({
  whatIfOpen,
  whatIfRequestId,
  whatIfType,
  whatIfCandidates,
  whatIfActiveId,
  whatIfSimulatedPoints,
  whatIfDeltaPoints,
  whatIfDeltaRank,
  whatIfTransferSearch,
  onTransferSearchChange,
  onSelectCandidate,
  onWhatIfReset,
  onWhatIfClose,
}: LivePitchWhatIfProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  // The panel renders below the pitch, out of view of the tile and most pitch
  // buttons that open it. Bring it into view so the press has a visible result.
  useEffect(() => {
    if (!whatIfOpen) return;
    panelRef.current?.focus({ preventScroll: true });
    panelRef.current?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [whatIfOpen, whatIfRequestId]);

  if (!whatIfOpen) {
    return null;
  }
  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      data-testid="what-if-panel"
      style={{ scrollMarginBlock: '60px calc(72px + env(safe-area-inset-bottom))' }}
    >
      <WhatIfPanel
        type={whatIfType}
        candidates={whatIfCandidates}
        activeId={whatIfActiveId}
        simulatedPoints={whatIfSimulatedPoints}
        deltaPoints={whatIfDeltaPoints}
        deltaRank={whatIfDeltaRank}
        transferSearch={whatIfType === 'transfer' ? whatIfTransferSearch : undefined}
        onTransferSearchChange={whatIfType === 'transfer' ? onTransferSearchChange : undefined}
        onSelectCandidate={onSelectCandidate}
        onReset={onWhatIfReset}
        onClose={onWhatIfClose}
      />
    </div>
  );
}

export function LivePitchColumn(props: LivePitchColumnProps & { score: TouchlineScoreProps }) {
  const theme = useThemeName();
  const { teamName, formation, label, pitchRows, bench, onWhatIf } = props;
  const { ownershipMode, setOwnershipMode, ownershipFor, ownershipNote } = usePitchOwnership(
    props.top10kPayload,
    [...pitchRows.flat(), ...bench]
  );
  const isDataReady = pitchRows.length > 0;
  const ownership = isDataReady ? (
    <OwnershipToggle
      ownershipMode={ownershipMode}
      onChange={setOwnershipMode}
      ownershipNote={ownershipNote}
    />
  ) : null;
  const bonus =
    isDataReady && props.provisionalBonusTotal > 0 ? (
      <ProvisionalBonusNote provisionalBonusTotal={props.provisionalBonusTotal} />
    ) : null;
  if (theme === 'touchline' && isDataReady) {
    return (
      <>
        <TouchlineTeam {...props} ownershipFor={ownershipFor}>
          <LivePitchWhatIf {...props} />
        </TouchlineTeam>
        {ownership}
        {bonus}
      </>
    );
  }
  return (
    <>
      <Pitch teamName={teamName} formation={formation} label={label}>
        {ownership}
        {isDataReady ? (
          <PitchPlayers
            pitchRows={pitchRows}
            bench={bench}
            ownershipFor={ownershipFor}
            onWhatIf={onWhatIf}
          />
        ) : null}
        {bonus}
      </Pitch>
      <LivePitchWhatIf {...props} />
    </>
  );
}
