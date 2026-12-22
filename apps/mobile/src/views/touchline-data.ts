import type { TranslationKey } from '@simplyfpl/i18n';
import type { FplLeagueStanding, LiveSquadEvent } from '@simplyfpl/types';

import type { PitchPlayer } from './live-rank-pitch-data';

export function tableRows(rows: FplLeagueStanding[], myEntryId: number) {
  const me = rows.find((row) => row.entry === myEntryId);
  return rows.map((row) => ({
    id: row.entry,
    rank: row.rank,
    team: row.entry_name || row.player_name,
    manager: row.entry_name ? row.player_name : undefined,
    gw: row.event_total,
    total: row.total,
    isMe: row.entry === myEntryId,
    movement: row.last_rank > 0 ? row.last_rank - row.rank : 0,
    // If we're outside this page, a gap to first place would be misleading.
    ...(me ? { gap: row.total - me.total } : {}),
  }));
}

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

export function expansionLabel(isExpanded: boolean, total: number, translate: Translate) {
  return isExpanded
    ? translate('league_card.show_fewer')
    : translate('league_card.show_all', { count: total });
}

// The event is priced on the original picks. When the displayed squad gives
// the scorer a different armband, that figure would disagree with the score.
function goalNote(event: LiveSquadEvent, pitchRows: PitchPlayer[][]) {
  const shown = pitchRows.flat().find((player) => player.key === event.elementId);
  const isCaptain = shown?.isCaptain ?? event.isCaptain;
  const role = isCaptain ? ' Your captain.' : '';
  const gain = isCaptain === event.isCaptain ? ` +${event.pointsDelta} on that update.` : '';
  return { note: `${event.playerName} scores!${role}${gain}`, celebrate: true };
}

export function matchNote(
  event: LiveSquadEvent | undefined,
  pitchRows: PitchPlayer[][],
  bonus: number
) {
  if (event?.kind === 'goal' && !event.onBench && event.pointsDelta > 0) {
    return goalNote(event, pitchRows);
  }
  if (bonus > 0) {
    const pending = bonus === 1 ? 'is' : 'are';
    return {
      note: `Mind the bonus. ${bonus} of your points ${pending} still provisional.`,
      celebrate: false,
    };
  }
  const skipper = pitchRows.flat().find((player) => player.isCaptain);
  if (!skipper || skipper.badgeTone === 'tbp') return null;
  const name = skipper.name.replace(/ \(C\)$/, '');
  return {
    note: `${name} has the armband. Captain points so far · ${skipper.badge}.`,
    celebrate: false,
  };
}
