'use client';

import { useState } from 'react';

import { formatNumber, formatOrdinal, useTranslation } from '@simplyfpl/i18n';
import {
  touchline as color,
  Text,
  TouchlineButton,
  TouchlineFrank,
  TouchlineShirt,
  TouchlineTable,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { goalExample } from './touchline-example';
import { Kicker, Paragraph, SectionLink } from './touchline-type';

// Static editorial examples. No saved entry, query cache or live ranking engine is involved.
const CAPTAINS = [
  { name: 'Okafor', key: 5, score: 61, rank: 412300 },
  { name: 'Marlow', key: 4, score: 63, rank: 389700 },
  { name: 'Ives', key: 3, score: 58, rank: 447900 },
] as const;
const CONTAINER = { containerType: 'inline-size' } as const;

function Score({ points, rank, position }: { points: number; rank: number; position?: number }) {
  const { t, locale } = useTranslation();
  const values = [
    [t('touchline.gw_points'), String(points)],
    [t('touchline.rank'), formatNumber(rank, locale)],
  ];
  if (position !== undefined)
    values.push([t('touchline.position'), formatOrdinal(position, locale)]);
  return (
    <XStack
      aria-live="polite"
      aria-atomic="true"
      gap={8}
      justifyContent="space-between"
      padding={14}
      backgroundColor={color.night}
      borderTopWidth={2}
      borderColor={color.mint}
    >
      {values.map(([label, value]) => (
        <YStack key={label} gap={3} flexShrink={1}>
          <Text fontSize="14px sm:12px" fontFamily="body" color={color.pale} fontWeight="700">
            {label}
          </Text>
          <Text fontSize="26px sm:20px" lineHeight="30px" fontFamily="mono" color={color.gold}>
            {value}
          </Text>
        </YStack>
      ))}
    </XStack>
  );
}

function GoalFilm({ hasScored }: { hasScored: boolean }) {
  const { t } = useTranslation();
  const [isPaused, setPaused] = useState(false);
  return (
    <div className="sf-demo-frame" data-motion={isPaused ? 'off' : 'on'}>
      <img
        alt=""
        loading="lazy"
        decoding="async"
        src="/touchline/goal-640.webp"
        width="640"
        height="360"
      />
      <img
        alt=""
        loading="lazy"
        decoding="async"
        src="/touchline/frank-celebrates-640.webp"
        width="640"
        height="360"
        style={{ opacity: hasScored ? 1 : 0 }}
      />
      <Text
        render="button"
        role="button"
        aria-pressed={isPaused}
        cursor="pointer"
        onPress={() => setPaused((v) => !v)}
        position="absolute"
        bottom={9}
        right={10}
        paddingHorizontal={12}
        minHeight={44}
        color={color.cream}
        backgroundColor={color.ink}
        fontSize={13}
        fontWeight="700"
      >
        {isPaused ? t('touchline.resume') : t('touchline.pause')}
      </Text>
    </div>
  );
}

function GoalControls({
  hasScored,
  setAfter,
}: {
  hasScored: boolean;
  setAfter: (value: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <XStack gap={4}>
      <YStack flex={1}>
        <TouchlineButton
          label={'71′ ' + t('touchline.before')}
          active={!hasScored}
          onPress={() => setAfter(false)}
        />
      </YStack>
      <YStack flex={1}>
        <TouchlineButton
          label={'72′ ' + t('touchline.after')}
          active={hasScored}
          onPress={() => setAfter(true)}
        />
      </YStack>
    </XStack>
  );
}

function GoalIntro({ hasScored }: { hasScored: boolean }) {
  const { t } = useTranslation();
  return (
    <YStack width="45% md:100%" gap={17} style={CONTAINER}>
      <Kicker dark>{t('touchline.matchday')}</Kicker>
      <h2 className="sf-display" style={{ color: color.cream }}>
        {t('touchline.goal_title')}
      </h2>
      <Paragraph dark>{t('touchline.goal_copy')}</Paragraph>
      <GoalFilm hasScored={hasScored} />
      <Paragraph dark>{t('touchline.compare')}</Paragraph>
    </YStack>
  );
}
function GoalStory() {
  const { t } = useTranslation();
  const [hasScored, setAfter] = useState(false);
  const data = goalExample(hasScored);
  return (
    <XStack
      render="section"
      id="matchday"
      flexDirection="row md:column"
      alignItems="center"
      gap="5vw md:24px"
      paddingHorizontal="5vw md:16px"
      paddingVertical="64px sm:34px"
      backgroundColor={color.night}
    >
      <GoalIntro hasScored={hasScored} />
      <YStack
        flexGrow={1}
        flexBasis="0px md:auto"
        minWidth={0}
        width="md:100%"
        gap={12}
        data-testid="touchline-goal"
      >
        <Text fontFamily="mono" fontSize={14} color={color.mint}>
          {t('touchline.demo_label')} · {t('touchline.demo')}
        </Text>
        <GoalControls hasScored={hasScored} setAfter={setAfter} />
        <YStack borderWidth={1} borderColor={color.slate}>
          <Score points={data.gw} rank={data.rank} position={data.position} />
          <TouchlineTable rows={data.rows} />
          <TouchlineFrank
            celebrate={hasScored}
            note={hasScored ? t('touchline.after_note') : t('touchline.before_note')}
          />
        </YStack>
        {hasScored ? (
          <Text color={color.cream} fontSize={15} lineHeight="21px">
            {t('touchline.challenge_copy')}
          </Text>
        ) : null}
      </YStack>
    </XStack>
  );
}

type Captain = (typeof CAPTAINS)[number];
function Choices({ selected, select }: { selected: Captain; select: (player: Captain) => void }) {
  return (
    <XStack gap={5}>
      {CAPTAINS.map((captain) => {
        const isPicked = selected === captain;
        return (
          <YStack
            key={captain.key}
            render="button"
            role="button"
            aria-pressed={isPicked}
            cursor="pointer"
            flex={1}
            alignItems="center"
            paddingVertical={13}
            gap={6}
            backgroundColor={isPicked ? color.gold : color.pale}
            onPress={() => select(captain)}
          >
            <TouchlineShirt keeper={false} playerKey={captain.key} width={44} />
            <Text fontWeight="700" fontSize={15} color={color.ink}>
              {captain.name}
            </Text>
          </YStack>
        );
      })}
    </XStack>
  );
}

function CaptainStory() {
  const { t } = useTranslation();
  const [selected, select] = useState<Captain>(CAPTAINS[0]);
  return (
    <XStack
      render="section"
      id="what-if"
      flexDirection="row md:column"
      alignItems="center"
      gap="5vw md:24px"
      paddingHorizontal="5vw md:16px"
      paddingVertical="52px sm:32px"
      backgroundColor={color.paper}
    >
      <YStack width="45% md:100%" gap={16} style={CONTAINER}>
        <Kicker>{t('touchline.what_if')}</Kicker>
        <h2 className="sf-display">{t('touchline.what_title')}</h2>
        <Paragraph>{t('touchline.what_copy')}</Paragraph>
      </YStack>
      <YStack
        flexGrow={1}
        flexBasis="0px md:auto"
        minWidth={0}
        width="md:100%"
        backgroundColor={color.ink}
        padding={12}
        gap={12}
        data-testid="touchline-captains"
      >
        <Text fontWeight="700" fontSize={14} color={color.cream}>
          {t('touchline.pick')} · {t('touchline.demo')}
        </Text>
        <Choices selected={selected} select={select} />
        <Score points={selected.score} rank={selected.rank} />
      </YStack>
    </XStack>
  );
}

function Replay() {
  const { t } = useTranslation();
  return (
    <XStack
      flexDirection="row md:column"
      alignItems="center"
      gap="5vw md:16px"
      backgroundColor={color.ink}
      paddingVertical="40px sm:26px"
      paddingHorizontal="5vw md:16px"
    >
      <YStack width="45% md:100%" style={CONTAINER}>
        <h2 style={{ color: color.gold }} className="sf-display">
          {t('touchline.replay')}
        </h2>
      </YStack>
      <YStack flexGrow={1} flexBasis="0px md:auto" minWidth={0} width="md:100%" gap={5}>
        <Paragraph dark>{t('touchline.replay_copy')}</Paragraph>
        <SectionLink href="/replay" dark>
          {t('touchline.replay_link')}
        </SectionLink>
      </YStack>
    </XStack>
  );
}

export function Matchday() {
  return (
    <>
      <GoalStory />
      <CaptainStory />
      <Replay />
    </>
  );
}
