'use client';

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
      fontFamily="$body"
      fontSize={10.5}
      color="$colorMuted"
      marginTop={8}
      aria-label={t('live_rank.provisional_bonus_aria')}
    >
      Includes provisional bonus (
      <Text fontFamily="$mono" fontSize={10.5} color="$colorMuted">
        +{provisionalBonusTotal}b?
      </Text>
      ) — not yet confirmed by FPL
    </Text>
  );
}

type LivePitchWhatIfProps = Pick<
  LivePitchColumnProps,
  | 'whatIfOpen'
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

function LivePitchWhatIf({
  whatIfOpen,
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
  if (!whatIfOpen) {
    return null;
  }
  return (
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
  );
}

export function LivePitchColumn({
  teamName,
  formation,
  label,
  pitchRows,
  bench,
  top10kPayload,
  provisionalBonusTotal,
  onWhatIf,
  ...whatIfProps
}: LivePitchColumnProps) {
  const { ownershipMode, setOwnershipMode, ownershipFor, ownershipNote } = usePitchOwnership(
    top10kPayload,
    [...pitchRows.flat(), ...bench]
  );

  const isDataReady = pitchRows.length > 0;

  return (
    <>
      <Pitch teamName={teamName} formation={formation} label={label}>
        {isDataReady ? (
          <OwnershipToggle
            ownershipMode={ownershipMode}
            onChange={setOwnershipMode}
            ownershipNote={ownershipNote}
          />
        ) : null}
        {isDataReady ? (
          <PitchPlayers
            pitchRows={pitchRows}
            bench={bench}
            ownershipFor={ownershipFor}
            onWhatIf={onWhatIf}
          />
        ) : null}
        {isDataReady && provisionalBonusTotal > 0 ? (
          <ProvisionalBonusNote provisionalBonusTotal={provisionalBonusTotal} />
        ) : null}
      </Pitch>
      <LivePitchWhatIf {...whatIfProps} />
    </>
  );
}
