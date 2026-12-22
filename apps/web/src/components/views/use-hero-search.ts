'use client';

import { useState } from 'react';

import { fplClient } from '@simplyfpl/fpl-client';
import { useTranslation } from '@simplyfpl/i18n';

import { setSavedEntryId } from '@/lib/saved-entry-id';

import { lookupEntry, parseEntryId } from '../team-id-search';

export function useHeroSearch(onSave: ((entryId: number) => void) | undefined) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  async function handleSubmit() {
    if (isChecking) return;
    setError(null);
    const id = parseEntryId(input);
    if (!id) {
      setError(t('hero.search_error'));
      return;
    }

    setIsChecking(true);
    const result = await lookupEntry(id, fplClient.getEntry);
    setIsChecking(false);

    if (result.status === 'not-found') {
      setError(t('hero.not_found_error'));
      return;
    }
    if (result.status === 'error') {
      setError(t('hero.network_error'));
      return;
    }

    setSavedEntryId(id);
    if (onSave) {
      onSave(id);
    } else {
      window.location.href = '/';
    }
  }

  return { input, setInput, error, isChecking, handleSubmit };
}
