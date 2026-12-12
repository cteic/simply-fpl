import { useEffect, useMemo, useState } from 'react';

import { useQuery } from '@tanstack/react-query';

import { fplClient } from '@simplyfpl/fpl-client';

import { useAuth } from '../auth/use-auth';
import { resolveTier } from '../subscriptions/entitlement';
import {
  claimTeaserRival,
  gateRivalDossier,
  readTeaserRival,
  resolveRivalDossierAccess,
  type RivalDossier,
  type RivalDossierAccess,
} from './rival-dossier';

const DOSSIER_STALE_MS = 5 * 60_000;

export interface UseRivalDossierOptions {
  /** Gameweek being planned for. The free slot is counted per gameweek. */
  gw: number | null;
  /** The viewer's own entry, for the hits-when-behind figure. */
  userEntryId?: number | null;
  /** Set when the rival's row is open. A closed row fetches nothing. */
  enabled?: boolean;
}

export interface UseRivalDossierResult {
  dossier: RivalDossier | null;
  access: RivalDossierAccess;
  isLoading: boolean;
  error: Error | null;
}

/**
 * One rival's dossier, cut down to what the viewer's tier covers. Fetches only
 * while `enabled`, so a league page costs nothing until a row is opened.
 */
export function useRivalDossier(
  leagueId: number,
  rivalEntryId: number,
  { gw, userEntryId = null, enabled = true }: UseRivalDossierOptions
): UseRivalDossierResult {
  const { tier: rawTier, user } = useAuth();
  const tier = resolveTier({ tier: rawTier });
  const userId = user?.id ?? null;

  // Undefined until the free slot has been read, so a locked rival never fetches.
  const [teaserEntryId, setTeaserEntryId] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    if (tier !== 'free' || gw === null) return;
    // Opening a row takes the slot. A closed row only reads who holds it.
    setTeaserEntryId(
      enabled ? claimTeaserRival({ userId, gw, rivalEntryId }) : readTeaserRival({ userId, gw })
    );
  }, [tier, gw, enabled, userId, rivalEntryId]);

  const access = useMemo(
    () => resolveRivalDossierAccess({ tier, rivalEntryId, teaserEntryId: teaserEntryId ?? null }),
    [tier, rivalEntryId, teaserEntryId]
  );
  const isSlotKnown = tier !== 'free' || teaserEntryId !== undefined;

  const query = useQuery({
    queryKey: ['rival-dossier', leagueId, rivalEntryId, userEntryId, gw],
    queryFn: () => fplClient.getRivalProfile(rivalEntryId, userEntryId ?? undefined),
    enabled: enabled && isSlotKnown && access.canViewCaptainCall,
    staleTime: DOSSIER_STALE_MS,
  });

  const dossier = useMemo(
    () => (query.data ? gateRivalDossier(query.data, access) : null),
    [query.data, access]
  );

  return { dossier, access, isLoading: query.isLoading, error: query.error };
}
