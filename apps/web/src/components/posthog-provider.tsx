'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { usePathname } from 'next/navigation';

import type { PostHog } from 'posthog-js';

import { auth } from '@simplyfpl/features';
import { AnalyticsConsentBanner } from '@simplyfpl/ui';

import { ANALYTICS_EVENT, sanitizeCaptureResult, sanitizePath } from '@/lib/analytics';
import { loadPostHogWithRetry } from '@/lib/posthog-client';

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://eu.i.posthog.com';
const CONSENT_COOKIE_NAME = 'ph_consent';
const CONSENT_MAX_AGE = 365 * 24 * 60 * 60;

type ConsentState = 'accepted' | 'declined' | null;

function readConsentCookie(): ConsentState {
  if (typeof document === 'undefined') return null;
  const match = /(?:^|;\s*)ph_consent=([^;]*)/.exec(document.cookie);
  if (!match) return null;
  const v = match[1];
  return v === 'accepted' || v === 'declined' ? v : null;
}

function writeConsentCookie(value: 'accepted' | 'declined') {
  document.cookie = `${CONSENT_COOKIE_NAME}=${value}; path=/; max-age=${CONSENT_MAX_AGE}; SameSite=Lax`;
}

async function resolveAnalyticsId(): Promise<string | null> {
  try {
    const res = await fetch('/api/analytics/identity', { credentials: 'same-origin' });
    if (!res.ok) return null;
    const body = (await res.json()) as { id: string | null };
    return body.id;
  } catch {
    return null;
  }
}

interface PostHogProviderProps {
  children: ReactNode;
}

function initPostHog(posthog: PostHog, key: string) {
  posthog.init(key, {
    api_host: POSTHOG_HOST,
    capture_pageview: false,
    capture_pageleave: true,
    person_profiles: 'identified_only',
    // Manual capture only — prevents URL-embedded IDs reaching PostHog via autocapture.
    autocapture: false,
    // Rewrites URL properties ($current_url, $referrer, ...) so FPL IDs never leave the browser.
    before_send: sanitizeCaptureResult,
    session_recording: {
      // Mask every text node and input so replays never show manager or team names.
      maskTextSelector: '*',
      maskAllInputs: true,
      blockSelector: '[data-private]',
      // 10% of free-tier sessions are sampled. Pro sessions that touch a Pro
      // feature are force-started below (100%) so subscriber pain is always
      // visible without recording the full free cohort.
      sampleRate: 0.1,
    },
  });
}

function usePostHogIdentity(posthog: PostHog | null) {
  const identifyRef = useRef(false);
  const proRecordingRef = useRef(false);
  const { user, isPro } = auth.useAuth();

  // Identify authenticated users with a server-issued, salted SHA-256 hash.
  // No email, name, or raw Supabase user ID is ever sent to PostHog.
  useEffect(() => {
    if (!posthog) return;
    if (user && !identifyRef.current) {
      identifyRef.current = true;
      void resolveAnalyticsId().then((id) => {
        if (id) posthog.identify(id);
      });
    }
    if (!user && identifyRef.current) {
      identifyRef.current = false;
      posthog.reset();
    }
  }, [posthog, user]);

  // Force 100% session recording for Pro users touching a Pro feature.
  useEffect(() => {
    if (!posthog || !isPro || proRecordingRef.current) return;
    proRecordingRef.current = true;
    posthog.startSessionRecording();
  }, [posthog, isPro]);
}

export function PostHogProvider({ children }: PostHogProviderProps) {
  const [consent, setConsent] = useState<ConsentState>(null);
  const [posthog, setPosthog] = useState<PostHog | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    const saved = readConsentCookie();
    if (saved !== null) setConsent(saved);
  }, []);

  // PostHog is absent (no download, no cookies, no network) until consent is
  // accepted. Only then is posthog-js fetched and initialised.
  useEffect(() => {
    const key = POSTHOG_KEY;
    if (consent !== 'accepted' || !key) return;
    let isCurrent = true;
    loadPostHogWithRetry((client) => initPostHog(client, key))
      .then((client) => {
        if (isCurrent) setPosthog(client);
      })
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [consent]);

  usePostHogIdentity(posthog);

  // Capture page views with numeric segments stripped from the path.
  useEffect(() => {
    if (!posthog) return;
    posthog.capture(ANALYTICS_EVENT.PAGE_VIEWED, { path: sanitizePath(pathname) });
  }, [posthog, pathname]);

  function handleAccept() {
    writeConsentCookie('accepted');
    setConsent('accepted');
  }

  function handleDecline() {
    writeConsentCookie('declined');
    setConsent('declined');
  }

  return (
    <>
      {consent === null && (
        <AnalyticsConsentBanner onAccept={handleAccept} onDecline={handleDecline} />
      )}
      {children}
    </>
  );
}
