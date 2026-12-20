import { useQuery } from '@tanstack/react-query';

import type { EntryNewsResponse } from '@simplyfpl/types';

const API_BASE_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';

async function fetchEntryNews(entryId: number): Promise<EntryNewsResponse> {
  const res = await fetch(`${API_BASE_URL}/news/entry/${entryId}`);
  if (!res.ok) {
    throw new Error(`/news/entry/${entryId} ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as EntryNewsResponse;
}

export function useEntryNews(entryId: number | null) {
  return useQuery({
    queryKey: ['entry-news', entryId],
    queryFn: () => {
      if (entryId === null) throw new Error('entryId required');
      return fetchEntryNews(entryId);
    },
    enabled: entryId !== null,
    staleTime: 5 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
  });
}
