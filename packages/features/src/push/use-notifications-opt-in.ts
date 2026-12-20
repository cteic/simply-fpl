import { useCallback, useEffect, useState } from 'react';

import type { LeagueAlertRule } from '@simplyfpl/types';

import {
  DEFAULT_PREFS,
  parseLeagueAlertRows,
  parsePrefsResponse,
  prefsToApiBody,
  type NotificationPrefs,
} from './notification-prefs';

export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export type { LeagueAlertRule, NotificationPrefs };
export { parseLeagueAlertRows };

export interface UseNotificationsOptInOptions {
  vapidPublicKey: string;
  apiBase?: string;
}

export interface UseNotificationsOptInReturn {
  permission: NotificationPermissionState;
  isSubscribed: boolean;
  isLoading: boolean;
  prefs: NotificationPrefs;
  leagueAlerts: LeagueAlertRule[];
  error: string | null;
  subscribe: () => Promise<void>;
  unsubscribe: () => Promise<void>;
  updatePrefs: (updates: Partial<NotificationPrefs>) => Promise<void>;
  addLeagueAlert: (rule: Omit<LeagueAlertRule, 'leagueName'>) => Promise<void>;
  removeLeagueAlert: (leagueId: number) => Promise<void>;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) view[i] = raw.charCodeAt(i);
  return view;
}

function isSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function sendJson(url: string, method: string, body: unknown): Promise<Response> {
  return fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function registerPushSubscription(vapidPublicKey: string, apiBase: string): Promise<void> {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
  });

  const json = subscription.toJSON();
  const res = await sendJson(`${apiBase}/api/notifications/subscribe`, 'POST', {
    endpoint: json.endpoint,
    p256dh: json.keys?.['p256dh'],
    auth: json.keys?.['auth'],
  });

  if (!res.ok) throw new Error('Failed to register subscription');
}

async function removePushSubscription(apiBase: string): Promise<void> {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) {
    const endpoint = subscription.endpoint;
    await subscription.unsubscribe();
    await sendJson(`${apiBase}/api/notifications/subscribe`, 'DELETE', { endpoint });
  }
}

function usePushState() {
  const [permission, setPermission] = useState<NotificationPermissionState>('unsupported');
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupported()) {
      setPermission('unsupported');
      setIsLoading(false);
      return;
    }

    setPermission(Notification.permission);

    void navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((sub) => {
        setIsSubscribed(sub !== null);
        setIsLoading(false);
      })
      .catch(() => setIsLoading(false));
  }, []);

  return {
    permission,
    setPermission,
    isSubscribed,
    setIsSubscribed,
    isLoading,
    setIsLoading,
    error,
    setError,
  };
}

function usePushSubscription(vapidPublicKey: string, apiBase: string) {
  const state = usePushState();
  const { setPermission, setIsSubscribed, setIsLoading, setError } = state;

  const subscribe = useCallback(async () => {
    if (!isSupported()) return;
    setIsLoading(true);
    setError(null);

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') return;

      await registerPushSubscription(vapidPublicKey, apiBase);
      setIsSubscribed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enable notifications');
    } finally {
      setIsLoading(false);
    }
  }, [vapidPublicKey, apiBase, setPermission, setIsSubscribed, setIsLoading, setError]);

  const unsubscribe = useCallback(async () => {
    if (!isSupported()) return;
    setIsLoading(true);
    setError(null);

    try {
      await removePushSubscription(apiBase);
      setIsSubscribed(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disable notifications');
    } finally {
      setIsLoading(false);
    }
  }, [apiBase, setIsSubscribed, setIsLoading, setError]);

  return {
    permission: state.permission,
    isSubscribed: state.isSubscribed,
    isLoading: state.isLoading,
    error: state.error,
    subscribe,
    unsubscribe,
  };
}

function useNotificationSettingsState(apiBase: string) {
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [leagueAlerts, setLeagueAlerts] = useState<LeagueAlertRule[]>([]);

  useEffect(() => {
    if (!isSupported()) return;

    void fetch(`${apiBase}/api/notifications/prefs`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: unknown) => {
        if (!data || typeof data !== 'object') return;
        setPrefs(parsePrefsResponse(data as Record<string, unknown>));
      })
      .catch(() => undefined);

    void fetch(`${apiBase}/api/notifications/league-alerts`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: unknown) => {
        if (!Array.isArray(data)) return;
        setLeagueAlerts(parseLeagueAlertRows(data));
      })
      .catch(() => undefined);
  }, [apiBase]);

  return { prefs, setPrefs, leagueAlerts, setLeagueAlerts };
}

function useNotificationSettings(apiBase: string) {
  const { prefs, setPrefs, leagueAlerts, setLeagueAlerts } = useNotificationSettingsState(apiBase);

  const updatePrefs = useCallback(
    async (updates: Partial<NotificationPrefs>) => {
      setPrefs((prev) => ({ ...prev, ...updates }));
      await sendJson(`${apiBase}/api/notifications/prefs`, 'PUT', prefsToApiBody(updates)).catch(
        () => undefined
      );
    },
    [apiBase, setPrefs]
  );

  const addLeagueAlert = useCallback(
    async (rule: Omit<LeagueAlertRule, 'leagueName'>) => {
      setLeagueAlerts((prev) => {
        const filtered = prev.filter((r) => r.leagueId !== rule.leagueId);
        return [...filtered, rule];
      });
      await sendJson(`${apiBase}/api/notifications/league-alerts`, 'POST', {
        league_id: rule.leagueId,
        top_n: rule.topN,
        swing_n: rule.swingN,
      }).catch(() => undefined);
    },
    [apiBase, setLeagueAlerts]
  );

  const removeLeagueAlert = useCallback(
    async (leagueId: number) => {
      setLeagueAlerts((prev) => prev.filter((r) => r.leagueId !== leagueId));
      await sendJson(`${apiBase}/api/notifications/league-alerts`, 'DELETE', {
        league_id: leagueId,
      }).catch(() => undefined);
    },
    [apiBase, setLeagueAlerts]
  );

  return { prefs, leagueAlerts, updatePrefs, addLeagueAlert, removeLeagueAlert };
}

export function useNotificationsOptIn({
  vapidPublicKey,
  apiBase = '',
}: UseNotificationsOptInOptions): UseNotificationsOptInReturn {
  const subscription = usePushSubscription(vapidPublicKey, apiBase);
  const settings = useNotificationSettings(apiBase);

  return {
    permission: subscription.permission,
    isSubscribed: subscription.isSubscribed,
    isLoading: subscription.isLoading,
    prefs: settings.prefs,
    leagueAlerts: settings.leagueAlerts,
    error: subscription.error,
    subscribe: subscription.subscribe,
    unsubscribe: subscription.unsubscribe,
    updatePrefs: settings.updatePrefs,
    addLeagueAlert: settings.addLeagueAlert,
    removeLeagueAlert: settings.removeLeagueAlert,
  };
}
