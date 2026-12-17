import { selectDifferentialsTarget } from '@simplyfpl/features/rivals';
import type { DifferentialsTarget, DifferentialsTargetInput } from '@simplyfpl/features/rivals';
import { DEFAULT_LOCALE, t } from '@simplyfpl/i18n';
import type { SupportedLocale } from '@simplyfpl/i18n';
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

function failedRivalsMessage(
  failedRivals: FplLeagueStanding[],
  locale: SupportedLocale
): string | null {
  if (failedRivals.length === 0) return null;
  return t(
    'rivals.picks_error_named',
    { names: failedRivals.map((s) => s.player_name).join(', ') },
    locale
  );
}

function statusFor(
  target: Exclude<DifferentialsTarget, { kind: 'compare' }>,
  locale: SupportedLocale
): DifferentialsPanelState {
  if (target.kind === 'top-of-window') {
    return { kind: 'status', message: t('rivals.top_of_window', undefined, locale), tone: 'muted' };
  }
  if (target.kind === 'loading') {
    return {
      kind: 'status',
      message: t('rivals.loading_rival_picks', undefined, locale),
      tone: 'muted',
    };
  }
  const named = target.ownPicksFailed ? null : failedRivalsMessage(target.failedRivals, locale);
  return {
    kind: 'status',
    message: named ?? t('rivals.picks_error', undefined, locale),
    tone: 'danger',
  };
}

export function selectDifferentialsPanelState(
  input: DifferentialsTargetInput,
  locale: SupportedLocale = DEFAULT_LOCALE
): DifferentialsPanelState {
  const target = selectDifferentialsTarget(input);
  if (target.kind !== 'compare') return statusFor(target, locale);
  return {
    kind: 'compare',
    rival: target.rival,
    rivalPicks: target.rivalPicks,
    userPicks: target.userPicks,
    notice: failedRivalsMessage(target.failedRivals, locale),
  };
}
