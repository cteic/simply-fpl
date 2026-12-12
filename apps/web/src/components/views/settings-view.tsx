'use client';

import { useEffect, useState } from 'react';

import { useRouter } from 'next/navigation';

import { auth, push, subscriptions, theme as themeFeature } from '@simplyfpl/features';
import { useLocale, useTranslation } from '@simplyfpl/i18n';
import {
  Button,
  Card,
  FNote,
  LocaleSwitcher,
  NotificationsSettings,
  PageHeader,
  PageShell,
  SectionHeader,
  Text,
  ThemePicker,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { IS_WEB_PUSH_ENABLED, VAPID_PUBLIC_KEY } from '@/lib/feature-flags';

const { useAuth } = auth;
const { isPro } = subscriptions;
const { useThemeMode } = themeFeature;
const { useNotificationsOptIn } = push;

function TierChip({ tier }: { tier: string }) {
  if (tier === 'free') return null;
  return (
    <XStack
      backgroundColor="$brandBg"
      borderWidth={1}
      borderStyle="solid"
      borderColor="$brand"
      borderRadius={4}
      paddingHorizontal={6}
      paddingVertical={2}
      alignItems="center"
    >
      <Text fontFamily="$body" fontSize={9} fontWeight="700" color="$brand" letterSpacing={0.8}>
        {tier.toUpperCase()}
      </Text>
    </XStack>
  );
}

function usePortalSession() {
  const [isPortalLoading, setIsPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  async function handleManageSubscription() {
    setIsPortalLoading(true);
    setPortalError(null);
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setPortalError(body.error ?? 'Could not open billing portal.');
        return;
      }
      const data = (await res.json()) as { url: string };
      // Stripe customer portal is an external URL; bypass typed-routes.
      window.location.href = data.url;
    } catch {
      setPortalError('Network error. Please try again.');
    } finally {
      setIsPortalLoading(false);
    }
  }

  return { isPortalLoading, portalError, handleManageSubscription };
}

type Tier = ReturnType<typeof useAuth>['tier'];

function PlanRow({ tier }: { tier: Tier }) {
  const { t } = useTranslation();
  let planLabel = t('settings.plan_free');
  if (tier === 'ultimate') planLabel = t('settings.plan_ultimate');
  else if (tier === 'pro') planLabel = t('settings.plan_pro');

  return (
    <XStack justifyContent="space-between" alignItems="center">
      <Text fontFamily="$body" fontSize={12} color="$colorSubtle">
        {t('settings.label_plan')}
      </Text>
      <XStack gap={8} alignItems="center">
        <Text fontFamily="$body" fontSize={13} color="$color">
          {planLabel}
        </Text>
        <TierChip tier={tier} />
      </XStack>
    </XStack>
  );
}

function AccountCard({ email, tier }: { email: string | undefined; tier: Tier }) {
  const router = useRouter();
  const { t } = useTranslation();
  const { isPortalLoading, portalError, handleManageSubscription } = usePortalSession();

  return (
    <Card paddingHorizontal={24} paddingVertical={20} marginBottom={20}>
      <SectionHeader title={t('settings.section_account')} />
      <YStack gap={10} marginTop={8}>
        <Row label={t('settings.label_email')} value={email ?? '—'} />
        <PlanRow tier={tier} />
      </YStack>
      <YStack gap={8} marginTop={16}>
        {tier === 'free' ? (
          <XStack>
            <Button tone="primary" size="md" onPress={() => router.push('/upgrade')}>
              {t('settings.cta_upgrade')}
            </Button>
          </XStack>
        ) : null}
        {isPro(tier) ? (
          <XStack>
            <Button
              tone="ghost"
              size="md"
              onPress={() => {
                if (!isPortalLoading) void handleManageSubscription();
              }}
            >
              {isPortalLoading ? t('settings.cta_opening') : t('settings.cta_manage_subscription')}
            </Button>
          </XStack>
        ) : null}
        {portalError ? (
          <Text fontFamily="$body" fontSize={12} color="$negative">
            {portalError}
          </Text>
        ) : null}
      </YStack>
    </Card>
  );
}

function PreferencesCards() {
  const { t } = useTranslation();
  const { theme: activeTheme, setTheme } = useThemeMode();
  const { locale, setLocale } = useLocale();

  return (
    <>
      <Card paddingHorizontal={24} paddingVertical={20} marginBottom={20}>
        <SectionHeader title={t('settings.section_appearance')} />
        <YStack gap={12} marginTop={8}>
          <Text fontFamily="$body" fontSize={13} color="$colorMuted">
            {t('settings.appearance_description')}
          </Text>
          <ThemePicker value={activeTheme} onSelect={setTheme} />
        </YStack>
      </Card>

      <Card paddingHorizontal={24} paddingVertical={20} marginBottom={20}>
        <SectionHeader title={t('settings.section_language')} />
        <YStack gap={12} marginTop={8}>
          <Text fontFamily="$body" fontSize={13} color="$colorMuted">
            {t('settings.language_description')}
          </Text>
          <LocaleSwitcher value={locale} onSelect={setLocale} />
        </YStack>
      </Card>
    </>
  );
}

function SessionCard({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useTranslation();
  return (
    <Card paddingHorizontal={24} paddingVertical={20} marginBottom={20}>
      <SectionHeader title={t('settings.section_session')} />
      <YStack gap={10} marginTop={8}>
        <Text fontFamily="$body" fontSize={13} color="$colorMuted">
          {t('settings.session_description')}
        </Text>
        <XStack>
          <Button tone="ghost" size="md" onPress={onSignOut}>
            {t('settings.cta_sign_out')}
          </Button>
        </XStack>
      </YStack>
    </Card>
  );
}

interface NotificationsCardProps {
  tier: Tier;
  notifications: ReturnType<typeof useNotificationsOptIn>;
}

function NotificationsCard({ tier, notifications }: NotificationsCardProps) {
  const { t } = useTranslation();
  return (
    <Card paddingHorizontal={24} paddingVertical={20} marginBottom={20}>
      <SectionHeader title={t('settings.section_notifications')} />
      <YStack gap={12} marginTop={8}>
        <NotificationsSettings
          isPro={isPro(tier)}
          permission={notifications.permission}
          isSubscribed={notifications.isSubscribed}
          isLoading={notifications.isLoading}
          prefs={notifications.prefs}
          leagueAlerts={notifications.leagueAlerts}
          error={notifications.error}
          onSubscribe={() => {
            void notifications.subscribe();
          }}
          onUnsubscribe={() => {
            void notifications.unsubscribe();
          }}
          onTogglePref={(key, value) => {
            void notifications.updatePrefs({ [key]: value });
          }}
          onAddLeagueAlert={(rule) => {
            void notifications.addLeagueAlert(rule);
          }}
          onRemoveLeagueAlert={(leagueId) => {
            void notifications.removeLeagueAlert(leagueId);
          }}
        />
      </YStack>
    </Card>
  );
}

export function SettingsView() {
  const router = useRouter();
  const { session, user, tier, isLoading, signOut } = useAuth();
  const notifications = useNotificationsOptIn({ vapidPublicKey: VAPID_PUBLIC_KEY });
  const { t } = useTranslation();

  useEffect(() => {
    if (!isLoading && !session) {
      router.replace('/login');
    }
  }, [isLoading, session, router]);

  if (isLoading || !session) {
    return (
      <PageShell>
        <PageHeader title={t('settings.title')} meta={t('common.loading')} />
      </PageShell>
    );
  }

  async function handleSignOut() {
    await signOut();
    router.replace('/');
  }

  return (
    <PageShell>
      <PageHeader tone="stadium" title={t('settings.title')} meta={user?.email ?? ''} />

      <AccountCard email={user?.email} tier={tier} />

      <PreferencesCards />

      <SessionCard
        onSignOut={() => {
          void handleSignOut();
        }}
      />

      {IS_WEB_PUSH_ENABLED ? <NotificationsCard tier={tier} notifications={notifications} /> : null}

      <FNote>{t('settings.fnote')}</FNote>
    </PageShell>
  );
}

interface RowProps {
  label: string;
  value: string;
}

function Row({ label, value }: RowProps) {
  return (
    <XStack justifyContent="space-between" alignItems="center">
      <Text fontFamily="$body" fontSize={12} color="$colorSubtle">
        {label}
      </Text>
      <Text fontFamily="$body" fontSize={13} color="$color">
        {value}
      </Text>
    </XStack>
  );
}
