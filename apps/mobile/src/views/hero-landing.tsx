import { useState } from 'react';

import { ScrollView } from 'react-native';

import { StatusBar } from 'expo-status-bar';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fplClient, parseEntryId } from '@simplyfpl/fpl-client';
import { useTranslation } from '@simplyfpl/i18n';
import {
  Input,
  Logo,
  PitchBackground,
  TeamIdHelp,
  Text,
  touchline,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { StadiumGradient } from '@/components/stadium-gradient';
import { useMobileThemeMode } from '@/lib/mobile-theme-provider';
import { HERO_FEATURE_CARD } from '@/views/hero-feature-layout';
import { TouchlineIntro } from '@/views/touchline-intro';

const HERO_COPY = {
  eyebrow: 'Live FPL companion',
  headlineLead: 'Feel every ',
  headlineAccent: 'green arrow.',
  subhead:
    'Your live rank, mini-leagues and head-to-heads — updated the second a goal lands. No refreshing, no spinner.',
  ctaLabel: 'View live rank',
  ctaLabelChecking: 'Checking…',
  inputPlaceholder: 'Team ID or paste your FPL URL',
  searchError: 'Enter a numeric FPL team ID or paste an FPL team URL.',
  notFoundError: "We couldn't find a team with that ID. Double-check it and try again.",
  networkError: "Couldn't reach the server — please try again in a moment.",
  note: 'No sign-up needed — just paste your team ID.',
  disclaimer: 'SimplyFPL is not affiliated with the Premier League or Fantasy Premier League.',
};

const HERO_FEATURES = [
  {
    title: 'Real-time live rank',
    body: 'Your rank moves the instant a goal lands. Stop hitting refresh.',
  },
  {
    title: 'Never crashes under load',
    body: 'Served from the edge — fast and up when everyone rushes in.',
  },
  {
    title: 'Cohort & rivals insight',
    body: 'See where you stand vs the top 10k and the rivals in your leagues.',
  },
];

interface HeroLandingProps {
  onSave: (entryId: number) => void;
}

function lookupErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (message.toLowerCase().includes('404') || message.toLowerCase().includes('not found')) {
    return HERO_COPY.notFoundError;
  }
  return HERO_COPY.networkError;
}

function useTeamIdSubmit(onSave: (entryId: number) => void) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isChecking, setChecking] = useState(false);

  async function handleSubmit() {
    if (isChecking) return;
    setError(null);
    const id = parseEntryId(input);
    if (!id) {
      setError(HERO_COPY.searchError);
      return;
    }

    setChecking(true);
    try {
      await fplClient.getEntry(id);
    } catch (err) {
      setChecking(false);
      setError(lookupErrorMessage(err));
      return;
    }
    setChecking(false);
    onSave(id);
  }

  return { input, onChangeInput: setInput, error, isChecking, onSubmit: handleSubmit };
}

function HeroHeadline() {
  return (
    <>
      <Text
        fontFamily="body"
        fontSize={11}
        fontWeight="600"
        textTransform="uppercase"
        letterSpacing={2.4}
        color="#34D399"
      >
        {HERO_COPY.eyebrow}
      </Text>

      <Text
        fontFamily="body"
        fontWeight="700"
        fontSize={40}
        lineHeight="42px"
        letterSpacing={-1.4}
        textAlign="center"
        color="#FFFFFF"
      >
        {HERO_COPY.headlineLead}
        <Text color="#34D399">{HERO_COPY.headlineAccent}</Text>
      </Text>

      <Text
        fontFamily="body"
        fontSize={15}
        lineHeight="22px"
        textAlign="center"
        color="rgba(255,255,255,0.78)"
      >
        {HERO_COPY.subhead}
      </Text>
    </>
  );
}

interface TeamIdFormProps {
  input: string;
  retro?: boolean;
  onChangeInput: (value: string) => void;
  error: string | null;
  isChecking: boolean;
  onSubmit: () => Promise<void>;
}

function TeamIdForm(props: TeamIdFormProps) {
  const { input, onChangeInput, error, isChecking, onSubmit, retro = false } = props;
  const { t } = useTranslation();
  const label = retro ? t('hero.cta') : HERO_COPY.ctaLabel;
  const checking = retro ? t('hero.cta_checking') : HERO_COPY.ctaLabelChecking;
  return (
    <YStack width="100%" gap={10} marginTop={6}>
      <Input
        testID="team-id-input"
        value={input}
        onChangeText={onChangeInput}
        onSubmitEditing={() => {
          void onSubmit();
        }}
        aria-label={t('touchline.id')}
        placeholder={retro ? t('hero.input_placeholder') : HERO_COPY.inputPlaceholder}
        placeholderTextColor={touchline.pale}
        fontFamily="mono"
        fontSize={15}
        minHeight={48}
        backgroundColor="rgba(255,255,255,0.1)"
        borderColor="rgba(255,255,255,0.28) focus:#34D399"
        color="#FFFFFF"
      />
      <Text
        testID="search-button"
        onPress={onSubmit}
        textAlign="center"
        fontFamily="body"
        fontSize={15}
        fontWeight="700"
        color="#0B4F49"
        backgroundColor={retro ? touchline.gold : '#34D399'}
        role="button"
        aria-disabled={isChecking}
        paddingHorizontal={24}
        paddingVertical={14}
        borderRadius={8}
        opacity={`${isChecking ? 0.7 : 1} press:0.85`}
      >
        {isChecking ? checking : `${label} →`}
      </Text>
      {error ? (
        <Text fontFamily="body" fontSize={12} color="#FCA5A5" textAlign="center">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}

function HeroFeatures() {
  return (
    <XStack
      width="100%"
      gap={10}
      flexWrap="wrap"
      justifyContent="center"
      marginTop={8}
      flexDirection="row sm:column"
    >
      {HERO_FEATURES.map((feature) => (
        <YStack
          key={feature.title}
          {...HERO_FEATURE_CARD}
          backgroundColor="rgba(255,255,255,0.06)"
          borderWidth={1}
          borderColor="rgba(255,255,255,0.12)"
          borderRadius={12}
          paddingHorizontal={16}
          paddingVertical={14}
          gap={5}
        >
          <Text fontFamily="body" fontSize={13} fontWeight="600" color="#FFFFFF">
            {feature.title}
          </Text>
          <Text fontFamily="body" fontSize={12} lineHeight="17px" color="rgba(255,255,255,0.6)">
            {feature.body}
          </Text>
        </YStack>
      ))}
    </XStack>
  );
}

function HeroFooter() {
  return (
    <>
      <Text fontFamily="body" fontSize={13} color="rgba(255,255,255,0.55)" textAlign="center">
        {HERO_COPY.note}
      </Text>

      <TeamIdHelp tone="inverse" />

      <HeroFeatures />

      <Text
        fontFamily="body"
        fontSize={11}
        color="rgba(255,255,255,0.4)"
        textAlign="center"
        marginTop={12}
      >
        {HERO_COPY.disclaimer}
      </Text>
    </>
  );
}

export function HeroLanding({ onSave }: HeroLandingProps) {
  const insets = useSafeAreaInsets();
  const { theme } = useMobileThemeMode();
  const formState = useTeamIdSubmit(onSave);
  const form = <TeamIdForm {...formState} retro={theme === 'touchline'} />;
  if (theme === 'touchline') return <TouchlineIntro>{form}</TouchlineIntro>;
  return (
    <>
      <StatusBar style="light" />
      <ScrollView
        testID="screen-home"
        style={{ flex: 1, backgroundColor: '#0B4F49' }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <StadiumGradient
          flexGrow={1}
          paddingTop={insets.top + 40}
          paddingBottom={48}
          paddingHorizontal={22}
          alignItems="center"
          justifyContent="center"
        >
          <PitchBackground />
          <YStack
            maxWidth={560}
            width="100%"
            alignItems="center"
            gap={18}
            position="relative"
            zIndex={1}
          >
            <Logo variant="lockup" tone="stadium" size="lg" />

            <HeroHeadline />

            {form}
            <HeroFooter />
          </YStack>
        </StadiumGradient>
      </ScrollView>
    </>
  );
}
