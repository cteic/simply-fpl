'use client';

import { useState } from 'react';

import { t } from '@simplyfpl/i18n';
import type { LeagueAlertRule } from '@simplyfpl/types';

import { Text, XStack, YStack } from '../../tamagui-primitives';
import { Button } from '../button';
import { LeagueInput } from './league-input';

type NewLeagueAlert = Omit<LeagueAlertRule, 'leagueName'>;

function parseOptionalInt(input: string): number | null {
  return input ? parseInt(input, 10) : null;
}

function isMissing(value: number | null): boolean {
  return value === null || isNaN(value);
}

function usableOrNull(value: number | null): number | null {
  return value && !isNaN(value) ? value : null;
}

function parseLeagueAlert(
  leagueIdInput: string,
  topNInput: string,
  swingNInput: string
): NewLeagueAlert | null {
  const leagueId = parseInt(leagueIdInput, 10);
  const topN = parseOptionalInt(topNInput);
  const swingN = parseOptionalInt(swingNInput);
  if (!leagueId || isNaN(leagueId)) return null;
  if (isMissing(topN) && isMissing(swingN)) return null;
  return {
    leagueId,
    topN: usableOrNull(topN),
    swingN: usableOrNull(swingN),
  };
}

interface LeagueAlertRowProps {
  alert: LeagueAlertRule;
  onRemove: (leagueId: number) => void;
}

function LeagueAlertRow({ alert, onRemove }: LeagueAlertRowProps) {
  return (
    <XStack justifyContent="space-between" alignItems="center" gap={8}>
      <YStack flex={1} gap={1}>
        <Text fontFamily="$mono" fontSize={12} color="$color">
          {t('notifications.league_label', { leagueId: String(alert.leagueId) })}
          {alert.leagueName ? ` — ${alert.leagueName}` : ''}
        </Text>
        <Text fontFamily="$body" fontSize={11} color="$colorSubtle">
          {[
            alert.topN !== null ? t('notifications.league_top_n', { n: String(alert.topN) }) : null,
            alert.swingN !== null
              ? t('notifications.league_swing_n', { n: String(alert.swingN) })
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </YStack>
      <Button tone="ghost" size="sm" onPress={() => onRemove(alert.leagueId)}>
        {t('notifications.league_cta_remove')}
      </Button>
    </XStack>
  );
}

interface LeagueAlertDraft {
  leagueIdInput: string;
  setLeagueIdInput: (value: string) => void;
  topNInput: string;
  setTopNInput: (value: string) => void;
  swingNInput: string;
  setSwingNInput: (value: string) => void;
}

function useLeagueAlertDraft(): LeagueAlertDraft {
  const [leagueIdInput, setLeagueIdInput] = useState('');
  const [topNInput, setTopNInput] = useState('');
  const [swingNInput, setSwingNInput] = useState('');
  return { leagueIdInput, setLeagueIdInput, topNInput, setTopNInput, swingNInput, setSwingNInput };
}

interface LeagueAlertFormProps {
  draft: LeagueAlertDraft;
  onSave: () => void;
  onCancel: () => void;
}

function LeagueAlertForm({ draft, onSave, onCancel }: LeagueAlertFormProps) {
  return (
    <YStack gap={6} borderWidth={1} borderColor="$borderColor" borderRadius={6} padding={10}>
      <Text fontFamily="$body" fontSize={12} color="$colorSubtle">
        {t('notifications.league_id_label')}
      </Text>
      <LeagueInput
        value={draft.leagueIdInput}
        placeholder={t('notifications.league_id_placeholder')}
        onChange={draft.setLeagueIdInput}
      />
      <Text fontFamily="$body" fontSize={12} color="$colorSubtle" marginTop={4}>
        {t('notifications.league_top_n_hint')}
      </Text>
      <LeagueInput
        value={draft.topNInput}
        placeholder={t('notifications.league_top_n_placeholder')}
        onChange={draft.setTopNInput}
      />
      <Text fontFamily="$body" fontSize={12} color="$colorSubtle" marginTop={4}>
        {t('notifications.league_swing_n_hint')}
      </Text>
      <LeagueInput
        value={draft.swingNInput}
        placeholder={t('notifications.league_swing_n_placeholder')}
        onChange={draft.setSwingNInput}
      />
      <XStack gap={8} marginTop={4}>
        <Button tone="primary" size="sm" onPress={onSave}>
          {t('notifications.league_cta_save')}
        </Button>
        <Button tone="ghost" size="sm" onPress={onCancel}>
          {t('notifications.league_cta_cancel')}
        </Button>
      </XStack>
    </YStack>
  );
}

export interface LeagueAlertListProps {
  alerts: LeagueAlertRule[];
  onRemove: (leagueId: number) => void;
  onAdd: (rule: Omit<LeagueAlertRule, 'leagueName'>) => void;
}

export function LeagueAlertList({ alerts, onRemove, onAdd }: LeagueAlertListProps) {
  const [isAdding, setAdding] = useState(false);
  const draft = useLeagueAlertDraft();

  function handleAdd() {
    const rule = parseLeagueAlert(draft.leagueIdInput, draft.topNInput, draft.swingNInput);
    if (rule === null) return;
    onAdd(rule);
    draft.setLeagueIdInput('');
    draft.setTopNInput('');
    draft.setSwingNInput('');
    setAdding(false);
  }

  return (
    <YStack gap={8}>
      {alerts.length === 0 && !isAdding ? (
        <Text fontFamily="$body" fontSize={12} color="$colorSubtle">
          {t('notifications.no_league_alerts')}
        </Text>
      ) : null}
      {alerts.map((alert) => (
        <LeagueAlertRow key={alert.leagueId} alert={alert} onRemove={onRemove} />
      ))}
      {isAdding ? (
        <LeagueAlertForm draft={draft} onSave={handleAdd} onCancel={() => setAdding(false)} />
      ) : (
        <XStack>
          <Button tone="ghost" size="sm" onPress={() => setAdding(true)}>
            {t('notifications.league_cta_add')}
          </Button>
        </XStack>
      )}
    </YStack>
  );
}
