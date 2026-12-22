'use client';

import { useTranslation } from '@simplyfpl/i18n';
import { touchline as color, Input, TeamIdHelp, Text, XStack, YStack } from '@simplyfpl/ui';

import { useHeroSearch } from './use-hero-search';

interface LandingProps {
  onSave?: ((entryId: number) => void) | undefined;
}
const SUBMIT_STYLE = {
  color: color.cream,
  backgroundColor: color.ink,
  fontWeight: 700,
  cursor: 'pointer',
  minHeight: 48,
  flexGrow: 1,
  padding: '10px 12px',
} as const;
function TeamInput({ input, setInput, isChecking, error }: ReturnType<typeof useHeroSearch>) {
  const { t } = useTranslation();
  return (
    <XStack
      padding={4}
      gap={3}
      backgroundColor={color.cream}
      borderColor={color.ink}
      borderWidth={2}
      flexWrap="wrap"
      borderRadius={4}
    >
      <Input
        id="touchline-id"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        flexGrow={1}
        flexBasis="45%"
        minWidth={116}
        minHeight={48}
        value={input}
        onChangeText={setInput}
        placeholder={t('touchline.id_hint')}
        title={t('hero.input_placeholder')}
        backgroundColor={color.cream}
        color={color.ink}
        borderWidth={0}
        fontFamily="body"
        fontSize={16}
        placeholderTextColor={color.slate}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'touchline-error' : undefined}
      />
      <button type="submit" disabled={isChecking} aria-busy={isChecking} style={SUBMIT_STYLE}>
        {isChecking ? t('hero.cta_checking') : t('hero.cta') + ' →'}
      </button>
    </XStack>
  );
}

export function TeamForm({ onSave }: LandingProps) {
  const { t } = useTranslation();
  const search = useHeroSearch(onSave);
  const { error, handleSubmit } = search;
  return (
    <form
      id="touchline-entry"
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit();
      }}
    >
      <YStack gap={8} width="100%" maxWidth={580}>
        <label htmlFor="touchline-id" style={{ fontWeight: 700 }}>
          {t('touchline.id')}
        </label>
        <TeamInput {...search} />
        {error ? (
          <Text
            id="touchline-error"
            role="alert"
            fontSize={14}
            color={color.cream}
            backgroundColor={color.ink}
            padding={10}
          >
            {error}
          </Text>
        ) : null}
        <XStack gap={12} alignItems="center" flexWrap="wrap">
          <Text fontWeight="600" fontSize={14} color={color.ink}>
            {t('touchline.note')}
          </Text>
          <YStack
            backgroundColor={color.ink}
            paddingHorizontal={10}
            paddingVertical={3}
            borderRadius={3}
          >
            <TeamIdHelp tone="inverse" />
          </YStack>
        </XStack>
      </YStack>
    </form>
  );
}
