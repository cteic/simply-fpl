'use client';

import { t } from '@simplyfpl/i18n';
import type { LeagueAlertRule } from '@simplyfpl/types';

import { Text, XStack, YStack } from '../../tamagui-primitives';
import { Button } from '../button';
import { LeagueAlertList } from './league-alert-list';

type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

interface NotificationPrefs {
  deadlineReminder: boolean;
  captainScored: boolean;
  bonusConfirmed: boolean;
  goalScored: boolean;
  assist: boolean;
  redCard: boolean;
  rankSwing: boolean;
  rankSwingThreshold: number;
  quietHoursStart: number | null;
  quietHoursEnd: number | null;
}

export interface NotificationsSettingsProps {
  isPro: boolean;
  permission: NotificationPermissionState;
  isSubscribed: boolean;
  isLoading: boolean;
  prefs: NotificationPrefs;
  leagueAlerts: LeagueAlertRule[];
  error?: string | null;
  onSubscribe: () => void;
  onUnsubscribe: () => void;
  onTogglePref: (key: keyof NotificationPrefs, value: boolean | number | null) => void;
  onAddLeagueAlert: (rule: Omit<LeagueAlertRule, 'leagueName'>) => void;
  onRemoveLeagueAlert: (leagueId: number) => void;
}

const BLOCKED_MESSAGE_KEY = {
  unsupported: 'notifications.not_supported',
  denied: 'notifications.blocked',
} as const;

function blockedMessageKey(isPro: boolean, permission: NotificationPermissionState) {
  if (!isPro) return 'notifications.pro_only';
  if (permission === 'unsupported' || permission === 'denied') {
    return BLOCKED_MESSAGE_KEY[permission];
  }
  return null;
}

interface SubscribePromptProps {
  isLoading: boolean;
  onSubscribe: () => void;
}

function SubscribePrompt({ isLoading, onSubscribe }: SubscribePromptProps) {
  return (
    <YStack gap={8}>
      <Text fontFamily="$body" fontSize={13} color="$colorMuted">
        {t('notifications.subscribe_body')}
      </Text>
      <XStack>
        <Button tone="primary" size="md" onPress={isLoading ? () => {} : onSubscribe}>
          {isLoading ? t('notifications.cta_enabling') : t('notifications.cta_enable')}
        </Button>
      </XStack>
    </YStack>
  );
}

interface PrefTogglesProps {
  prefs: NotificationPrefs;
  onTogglePref: NotificationsSettingsProps['onTogglePref'];
}

function DeadlineResultToggles({ prefs, onTogglePref }: PrefTogglesProps) {
  return (
    <>
      <SectionLabel>{t('notifications.section_deadline_results')}</SectionLabel>
      <PrefToggle
        label={t('notifications.label_deadline_reminder')}
        description={t('notifications.label_deadline_desc')}
        enabled={prefs.deadlineReminder}
        onToggle={(v) => onTogglePref('deadlineReminder', v)}
      />
      <PrefToggle
        label={t('notifications.label_bonus_confirmed')}
        description={t('notifications.label_bonus_confirmed_desc')}
        enabled={prefs.bonusConfirmed}
        onToggle={(v) => onTogglePref('bonusConfirmed', v)}
      />
    </>
  );
}

function CaptainSquadToggles({ prefs, onTogglePref }: PrefTogglesProps) {
  return (
    <>
      <SectionLabel>{t('notifications.section_captain_squad')}</SectionLabel>
      <PrefToggle
        label={t('notifications.label_captain_scored')}
        description={t('notifications.label_captain_scored_desc')}
        enabled={prefs.captainScored}
        onToggle={(v) => onTogglePref('captainScored', v)}
      />
      <PrefToggle
        label={t('notifications.label_goal_scored')}
        description={t('notifications.label_goal_scored_desc')}
        enabled={prefs.goalScored}
        onToggle={(v) => onTogglePref('goalScored', v)}
      />
      <PrefToggle
        label={t('notifications.label_assist')}
        description={t('notifications.label_assist_desc')}
        enabled={prefs.assist}
        onToggle={(v) => onTogglePref('assist', v)}
      />
      <PrefToggle
        label={t('notifications.label_red_card')}
        description={t('notifications.label_red_card_desc')}
        enabled={prefs.redCard}
        onToggle={(v) => onTogglePref('redCard', v)}
      />
    </>
  );
}

type SubscribedPrefsProps = Pick<
  NotificationsSettingsProps,
  | 'isLoading'
  | 'prefs'
  | 'leagueAlerts'
  | 'onUnsubscribe'
  | 'onTogglePref'
  | 'onAddLeagueAlert'
  | 'onRemoveLeagueAlert'
>;

function SubscribedPrefs({
  isLoading,
  prefs,
  leagueAlerts,
  onUnsubscribe,
  onTogglePref,
  onAddLeagueAlert,
  onRemoveLeagueAlert,
}: SubscribedPrefsProps) {
  return (
    <YStack gap={16}>
      <DeadlineResultToggles prefs={prefs} onTogglePref={onTogglePref} />

      <CaptainSquadToggles prefs={prefs} onTogglePref={onTogglePref} />

      <SectionLabel>{t('notifications.section_league_rank')}</SectionLabel>
      <LeagueAlertList
        alerts={leagueAlerts}
        onRemove={onRemoveLeagueAlert}
        onAdd={onAddLeagueAlert}
      />

      <SectionLabel>{t('notifications.section_quiet_hours')}</SectionLabel>
      <QuietHoursControl
        start={prefs.quietHoursStart}
        end={prefs.quietHoursEnd}
        onUpdate={(start, end) => {
          onTogglePref('quietHoursStart', start);
          onTogglePref('quietHoursEnd', end);
        }}
      />

      <XStack marginTop={4}>
        <Button tone="ghost" size="md" onPress={isLoading ? () => {} : onUnsubscribe}>
          {isLoading ? t('notifications.cta_disabling') : t('notifications.cta_disable')}
        </Button>
      </XStack>
    </YStack>
  );
}

export function NotificationsSettings({
  isPro,
  permission,
  isSubscribed,
  isLoading,
  prefs,
  leagueAlerts,
  error,
  onSubscribe,
  onUnsubscribe,
  onTogglePref,
  onAddLeagueAlert,
  onRemoveLeagueAlert,
}: NotificationsSettingsProps) {
  const blockedKey = blockedMessageKey(isPro, permission);
  if (blockedKey !== null) {
    return (
      <Text fontFamily="$body" fontSize={13} color="$colorMuted">
        {t(blockedKey)}
      </Text>
    );
  }

  return (
    <YStack gap={12}>
      {!isSubscribed ? (
        <SubscribePrompt isLoading={isLoading} onSubscribe={onSubscribe} />
      ) : (
        <SubscribedPrefs
          isLoading={isLoading}
          prefs={prefs}
          leagueAlerts={leagueAlerts}
          onUnsubscribe={onUnsubscribe}
          onTogglePref={onTogglePref}
          onAddLeagueAlert={onAddLeagueAlert}
          onRemoveLeagueAlert={onRemoveLeagueAlert}
        />
      )}
      {error ? (
        <Text fontFamily="$body" fontSize={12} color="$colorError">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}

interface SectionLabelProps {
  children: string;
}

function SectionLabel({ children }: SectionLabelProps) {
  return (
    <Text
      fontFamily="$body"
      fontSize={11}
      color="$colorSubtle"
      textTransform="uppercase"
      letterSpacing={0.8}
    >
      {children}
    </Text>
  );
}

interface PrefToggleProps {
  label: string;
  description: string;
  enabled: boolean;
  onToggle: (value: boolean) => void;
}

function PrefToggle({ label, description, enabled, onToggle }: PrefToggleProps) {
  return (
    <XStack justifyContent="space-between" alignItems="center" gap={12}>
      <YStack flex={1} gap={2}>
        <Text fontFamily="$body" fontSize={13} color="$color">
          {label}
        </Text>
        <Text fontFamily="$body" fontSize={11} color="$colorSubtle">
          {description}
        </Text>
      </YStack>
      <Button tone="ghost" size="sm" onPress={() => onToggle(!enabled)}>
        {enabled ? t('notifications.toggle_on') : t('notifications.toggle_off')}
      </Button>
    </XStack>
  );
}

interface QuietHoursControlProps {
  start: number | null;
  end: number | null;
  onUpdate: (start: number | null, end: number | null) => void;
}

function QuietHoursControl({ start, end, onUpdate }: QuietHoursControlProps) {
  const isEnabled = start !== null && end !== null;

  return (
    <YStack gap={8}>
      <XStack justifyContent="space-between" alignItems="center">
        <YStack gap={2}>
          <Text fontFamily="$body" fontSize={13} color="$color">
            {t('notifications.quiet_hours_label')}
          </Text>
          <Text fontFamily="$body" fontSize={11} color="$colorSubtle">
            {isEnabled
              ? `${String(start).padStart(2, '0')}:00 – ${String(end).padStart(2, '0')}:00 UTC`
              : t('notifications.quiet_hours_disabled')}
          </Text>
        </YStack>
        <Button
          tone="ghost"
          size="sm"
          onPress={() => onUpdate(isEnabled ? null : 22, isEnabled ? null : 8)}
        >
          {isEnabled
            ? t('notifications.quiet_hours_cta_disable')
            : t('notifications.quiet_hours_cta_enable')}
        </Button>
      </XStack>
    </YStack>
  );
}
