'use client';

import { Suspense, useEffect, useState } from 'react';

import { useRouter } from 'next/navigation';

import { DashboardView } from '@/components/dashboard/dashboard-view';
import { readSavedEntryId, setSavedEntryId } from '@/lib/saved-entry-id';

import { HeroPreSaveView } from './hero-presave-view';
import { resolveHomeChoice, type HomeChoice } from './home-choice';
import { HomeSearchParamsWatcher, type HomeSearchParams } from './home-search-params';
import { clearSavedEntryHint } from './saved-entry-hint';
import { SavedEntryShell } from './saved-entry-shell';

export function HomeChooser() {
  const router = useRouter();
  const [params, setParams] = useState<HomeSearchParams | null>(null);
  // The server has no saved team, so it renders the hero and the loading
  // shell. The saved-entry hint shows a returning visitor the shell alone
  // until the effect below swaps in the dashboard.
  const [choice, setChoice] = useState<HomeChoice>('search');

  useEffect(() => {
    if (!params) return;
    const savedId = readSavedEntryId();

    const result = resolveHomeChoice({
      clear: params.clear,
      forceForm: params.forceForm,
      savedId,
    });
    if (result.clearStorage) {
      setSavedEntryId(null);
      router.replace('/');
    }
    if (result.choice === 'search') clearSavedEntryHint();
    setChoice(result.choice);
  }, [params, router]);

  function handleSearchSubmit(id: number): void {
    setChoice({ entryId: id });
    if (params?.forceForm) router.replace('/');
  }

  return (
    <>
      <Suspense fallback={null}>
        <HomeSearchParamsWatcher onChange={setParams} />
      </Suspense>
      {choice === 'search' ? (
        <>
          <SavedEntryShell />
          <HeroPreSaveView onSave={handleSearchSubmit} />
        </>
      ) : (
        <DashboardView entryId={choice.entryId} />
      )}
    </>
  );
}
