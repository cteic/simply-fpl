'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useTranslation } from '@simplyfpl/i18n';
import { TouchlineButton, TouchlinePitch, TouchlineTitle, XStack, YStack } from '@simplyfpl/ui';

import type { LivePitchColumnProps } from './live-pitch-column';
import type { OwnershipLookup } from './live-pitch-ownership';
import { TouchlineMatchNote, TouchlineScore, type TouchlineScoreProps } from './touchline-score';

interface TeamProps extends LivePitchColumnProps {
  score: TouchlineScoreProps;
  ownershipFor: OwnershipLookup;
  children: ReactNode;
}

function useCaptainLink(captainId: number | undefined, onWhatIf: TeamProps['onWhatIf']) {
  const hasOpened = useRef(false);
  useEffect(() => {
    if (hasOpened.current || captainId === undefined || window.location.hash !== '#captain-what-if')
      return;
    if (window.location.pathname !== '/') return;
    hasOpened.current = true;
    onWhatIf('captain', captainId);
  }, [captainId, onWhatIf]);
}

function PitchTabs({ isList, setList }: { isList: boolean; setList: (value: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <XStack gap={4}>
      <TouchlineButton
        label={t('touchline.pitch')}
        active={!isList}
        onPress={() => setList(false)}
      />
      <TouchlineButton label={t('touchline.list')} active={isList} onPress={() => setList(true)} />
    </XStack>
  );
}

export function TouchlineTeam(props: TeamProps) {
  const {
    teamName,
    formation,
    pitchRows,
    bench,
    ownershipFor,
    onWhatIf,
    score,
    provisionalBonusTotal,
    children,
  } = props;
  const [isList, setList] = useState(false);
  const { t } = useTranslation();
  const captain = pitchRows.flat().find((player) => player.isCaptain);
  useCaptainLink(captain?.key, onWhatIf);
  return (
    <YStack
      marginHorizontal="sm:-16px"
      marginTop="sm:-20px"
      marginBottom={10}
      data-testid="touchline-team"
    >
      <TouchlineTitle title={teamName} actions={<PitchTabs isList={isList} setList={setList} />} />
      <TouchlineScore {...score} />
      <TouchlinePitch
        list={isList}
        formation={formation}
        pitchRows={pitchRows}
        bench={bench}
        ownershipFor={ownershipFor}
        pitchNote={
          score.hero.shouldShowPostSubs
            ? t('touchline.projected')
            : t('league_table.col_gw') + String(score.hero.currentGw ?? '—')
        }
        onWhatIf={(player) => onWhatIf(player.isCaptain ? 'captain' : 'transfer', player.key)}
      />
      {children}
      <TouchlineMatchNote
        latest={score.latest}
        provisionalBonusTotal={provisionalBonusTotal}
        captain={captain}
      />
    </YStack>
  );
}
