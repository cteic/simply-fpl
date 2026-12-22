'use client';

import type { CSSProperties } from 'react';

import dynamic from 'next/dynamic';

import { useTranslation } from '@simplyfpl/i18n';
import { touchline as color, Text, XStack, YStack } from '@simplyfpl/ui';

import { IS_FRANK_ONDEMAND_ENABLED } from '@/lib/feature-flags';

import { TeamForm } from './touchline-entry';
import { Kicker, Paragraph, SectionLink } from './touchline-type';

const Matchday = dynamic(() => import('./touchline-tour').then((m) => m.Matchday));
const PROGRAMME: CSSProperties & { '--tl-ink': string } = {
  '--tl-ink': color.ink,
  color: color.ink,
};
const CONTAINER: CSSProperties = { containerType: 'inline-size' };
const GUTTER = '5vw md:20px';

interface LandingProps {
  onSave?: ((entryId: number) => void) | undefined;
}

function CoverIllustration() {
  const { t } = useTranslation();
  return (
    <YStack
      width="48% md:100%"
      minHeight="500px md:min(76vw,500px)"
      position="relative"
      overflow="hidden"
      borderLeftWidth="3px md:0px"
      borderTopWidth="0px md:3px"
      borderColor={color.ink}
      backgroundColor={color.amber}
    >
      <img
        alt=""
        fetchPriority="high"
        src="/touchline/frank-touchline-640.webp"
        srcSet="/touchline/frank-touchline-640.webp 640w, /touchline/frank-touchline.webp 1000w"
        sizes="(max-width: 960px) 100vw, 48vw"
        width="1000"
        height="1000"
        style={{
          width: '100%',
          height: '100%',
          position: 'absolute',
          inset: 0,
          objectFit: 'cover',
          objectPosition: '50% 12%',
        }}
      />
      <Text
        position="absolute"
        bottom="7%"
        right="6%"
        paddingHorizontal={22}
        paddingVertical={10}
        fontFamily="body"
        fontSize="22px sm:17px"
        fontWeight="700"
        backgroundColor={color.ink}
        color={color.cream}
        style={{ transform: 'skewX(-9deg)' }}
      >
        {t('touchline.frank')} · {t('touchline.gaffer')}
      </Text>
    </YStack>
  );
}

function Cover({ onSave }: LandingProps) {
  const { t } = useTranslation();
  return (
    <XStack flexDirection="row md:column" borderBottomWidth={3} borderColor={color.ink}>
      <YStack
        width="52% md:100%"
        minWidth={0}
        paddingHorizontal={GUTTER}
        justifyContent="center"
        paddingVertical="56px md:26px"
        gap="22px sm:15px"
        style={CONTAINER}
      >
        <Kicker>{t('touchline.weekend')}</Kicker>
        <h1 className="sf-display">{t('touchline.headline')}</h1>
        <Paragraph>{t('touchline.sub')}</Paragraph>
        <TeamForm onSave={onSave} />
      </YStack>
      <CoverIllustration />
    </XStack>
  );
}

function WeeklyPicks() {
  const { t } = useTranslation();
  return (
    <YStack borderBottomWidth={2} borderColor={color.ink}>
      <Text fontWeight="700" color={color.ink} paddingBottom={8} fontSize={13}>
        {t('touchline.demo_picks')}
      </Text>
      {(['touchline.captain_pick', 'touchline.transfer_pick', 'touchline.chip_pick'] as const).map(
        (key) => (
          <Text
            key={key}
            borderTopWidth={1}
            borderColor={color.ink}
            color={color.ink}
            paddingVertical={11}
            fontSize={16}
            fontWeight="600"
          >
            {t(key)}
          </Text>
        )
      )}
    </YStack>
  );
}

function Piazza() {
  return (
    <YStack position="relative" width="46% md:100%" minHeight="440px md:60vw" overflow="hidden">
      <img
        loading="lazy"
        decoding="async"
        alt=""
        width="640"
        height="427"
        src="/touchline/frank-tuesday-640.webp"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: '30% 25%',
        }}
      />
    </YStack>
  );
}
function Tuesday() {
  const { t } = useTranslation();
  return (
    <XStack
      render="section"
      id="frank"
      flexDirection="row md:column"
      alignItems="stretch"
      backgroundColor={color.cream}
    >
      <Piazza />
      <YStack
        width="54% md:100%"
        paddingHorizontal={GUTTER}
        paddingVertical="54px sm:30px"
        gap={16}
        style={CONTAINER}
      >
        <Kicker>{t('touchline.week')}</Kicker>
        <h2 className="sf-display">{t('touchline.week_title')}</h2>
        <Paragraph>{t('touchline.week_copy')}</Paragraph>
        <WeeklyPicks />
        {IS_FRANK_ONDEMAND_ENABLED ? (
          <Paragraph>
            <strong>{t('frank.ask_section_title')}.</strong> {t('touchline.ask')}
          </Paragraph>
        ) : null}
        <Text fontSize={14} color={color.slate}>
          {t('touchline.disclaimer')}
        </Text>
        <SectionLink href="/frank">{t('touchline.frank_link')}</SectionLink>
      </YStack>
    </XStack>
  );
}

function BackPage() {
  const { t } = useTranslation();
  return (
    <>
      <XStack
        flexDirection="row sm:column"
        justifyContent="space-between"
        alignItems="center sm:flex-start"
        gap={24}
        paddingHorizontal={GUTTER}
        paddingVertical="56px sm:36px"
      >
        <YStack flex={1} style={CONTAINER} width="100%">
          <h2 className="sf-display">{t('touchline.again')}</h2>
        </YStack>
        <button
          type="button"
          onClick={() => document.getElementById('touchline-id')?.focus()}
          style={{
            padding: '17px 26px',
            color: color.cream,
            background: color.ink,
            cursor: 'pointer',
            fontSize: 18,
            fontWeight: 700,
          }}
        >
          {t('hero.cta')} ↑
        </button>
      </XStack>
      <XStack
        paddingVertical={20}
        paddingHorizontal={GUTTER}
        backgroundColor={color.night}
        gap={10}
        flexWrap="wrap"
      >
        <Text fontWeight="700" fontSize={14} color={color.mint}>
          {t('touchline.developers')}
        </Text>
        <Text fontSize={14} color={color.cream} flexShrink={1}>
          {t('touchline.mcp')}
        </Text>
      </XStack>
    </>
  );
}

export function HeroPreSaveView({ onSave }: LandingProps = {}) {
  return (
    <YStack
      render="main"
      className="sf-programme"
      data-testid="home-unified-hero"
      backgroundColor={color.paper}
      style={PROGRAMME}
      width="100%"
      maxWidth={1800}
      marginHorizontal="auto"
    >
      <Cover onSave={onSave} />
      <Matchday />
      <Tuesday />
      <BackPage />
    </YStack>
  );
}
