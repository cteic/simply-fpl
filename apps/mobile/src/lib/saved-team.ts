import { useEffect, useState } from 'react';

import * as SecureStore from 'expo-secure-store';

const STORAGE_KEY = 'simplyfpl_last_entry_id';

export interface SavedTeamState {
  entryId: number | null;
  hydrated: boolean;
  save: (id: number) => void;
  clear: () => void;
}

/**
 * Native equivalent of the web app's localStorage-backed "last team ID".
 * Persists across launches via expo-secure-store.
 */
export function useSavedEntryId(): SavedTeamState {
  const [entryId, setEntryId] = useState<number | null>(null);
  const [isHydrated, setHydrated] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    SecureStore.getItemAsync(STORAGE_KEY)
      .then((raw) => {
        if (isCancelled) return;
        const parsed = raw === null ? NaN : Number(raw);
        if (Number.isInteger(parsed) && parsed > 0) setEntryId(parsed);
      })
      .catch(() => {
        // ignore — treat as no saved id
      })
      .finally(() => {
        if (!isCancelled) setHydrated(true);
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  const save = (id: number) => {
    setEntryId(id);
    void SecureStore.setItemAsync(STORAGE_KEY, String(id));
  };

  const clear = () => {
    setEntryId(null);
    void SecureStore.deleteItemAsync(STORAGE_KEY);
  };

  return { entryId, hydrated: isHydrated, save, clear };
}
