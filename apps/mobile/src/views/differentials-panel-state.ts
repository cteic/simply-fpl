import { selectDifferentialsTarget } from '@simplyfpl/features/rivals';
import type { DifferentialsTarget, DifferentialsTargetInput } from '@simplyfpl/features/rivals';
import { t } from '@simplyfpl/i18n';
import type { FplEntryGameweekPicks, FplLeagueStanding } from '@simplyfpl/types';

export type DifferentialsPanelState =
  | {
      kind: 'compare';
      rival: FplLeagueStanding;
      rivalPicks: FplEntryGameweekPicks;
      userPicks: FplEntryGameweekPicks;
      notice: string | null;
    }
  | { kind: 'status'; message: string; tone: 'muted' | 'danger' };

function failedRivalsMessage(failedRivals: FplLeagueStanding[]): string | null {
  if (failedRivals.length === 0) return null;
  return t('rivals.picks_error_named', {
    names: failedRivals.map((s) => s.player_name).join(', '),
  });
}

function statusFor(
  target: Exclude<DifferentialsTarget, { kind: 'compare' }>
): DifferentialsPanelState {
  if (target.kind === 'top-of-window') {
    return { kind: 'status', message: t('rivals.top_of_window'), tone: 'muted' };
  }
  if (target.kind === 'loading') {
    return { kind: 'status', message: t('rivals.loading_rival_picks'), tone: 'muted' };
  }
  const named = target.ownPicksFailed ? null : failedRivalsMessage(target.failedRivals);
  return { kind: 'status', message: named ?? t('rivals.picks_error'), tone: 'danger' };
}

export function selectDifferentialsPanelState(
  input: DifferentialsTargetInput
): DifferentialsPanelState {
  const target = selectDifferentialsTarget(input);
  if (target.kind !== 'compare') return statusFor(target);
  return {
    kind: 'compare',
    rival: target.rival,
    rivalPicks: target.rivalPicks,
    userPicks: target.userPicks,
    notice: failedRivalsMessage(target.failedRivals),
  };
}
