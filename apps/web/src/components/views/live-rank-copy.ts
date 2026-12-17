import { formatDate, t } from '@simplyfpl/i18n';
import type { SupportedLocale } from '@simplyfpl/i18n';
import type {
  LiveLogEntry,
  LiveSquadEvent,
  LiveSquadEventKind,
  SeasonStory,
} from '@simplyfpl/types';
import type { GameweekLogItem, LiveEventTone } from '@simplyfpl/ui';

export function parseEntryIdParam(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return null;
  return parsed;
}

export function formatLiveAgo(ms: number | null): string {
  if (ms === null || ms < 5_000) return 'just now';
  if (ms < 60_000) return `${Math.floor(ms / 1000)}s ago`;
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
  return `${Math.floor(ms / 3_600_000)}h ago`;
}

export const EVENT_LABEL_KEY = {
  goal: 'live_event.goal',
  assist: 'live_event.assist',
  bonus: 'live_event.bonus',
  red_card: 'live_event.red_card',
  clean_sheet_lost: 'live_event.clean_sheet_lost',
} as const satisfies Record<LiveSquadEventKind, string>;

export const EVENT_TONE: Record<LiveSquadEventKind, LiveEventTone> = {
  goal: 'positive',
  assist: 'positive',
  bonus: 'positive',
  red_card: 'negative',
  clean_sheet_lost: 'negative',
};

export function eventDetail(event: LiveSquadEvent): string | undefined {
  if (event.onBench) return t('live_event.on_bench');
  if (event.isCaptain) return t('live_event.captain');
  return undefined;
}

export function eventPoints(event: LiveSquadEvent): string | undefined {
  if (event.pointsDelta === 0) return undefined;
  return event.pointsDelta > 0 ? `+${event.pointsDelta}` : `−${Math.abs(event.pointsDelta)}`;
}

/** Rows for the match-day log, with the time each event was seen in the reader's locale. */
export function gameweekLogItems(log: LiveLogEntry[], locale: SupportedLocale): GameweekLogItem[] {
  return log.map(({ event, detectedAt }) => ({
    id: event.id,
    time: formatDate(new Date(detectedAt), locale, { hour: '2-digit', minute: '2-digit' }),
    kind: t(EVENT_LABEL_KEY[event.kind]),
    title: event.playerName,
    detail: eventDetail(event),
    points: eventPoints(event),
    tone: EVENT_TONE[event.kind],
  }));
}

/**
 * One line of season context under the rank chart: the current run of arrows
 * and the best rank reached. Null when there is nothing settled to report.
 */
export function describeSeason(story: SeasonStory): string | null {
  const parts: string[] = [];
  if (story.streak.length >= 2) {
    const key =
      story.streak.direction === 'green' ? 'live_rank.streak_green' : 'live_rank.streak_red';
    parts.push(t(key, { count: story.streak.length }));
  } else if (story.greenArrows + story.redArrows > 0) {
    parts.push(t('live_rank.arrows_tally', { green: story.greenArrows, red: story.redArrows }));
  }
  if (story.bestRank) {
    parts.push(
      t('live_rank.best_rank', {
        rank: story.bestRank.rank.toLocaleString(),
        gw: story.bestRank.gw,
      })
    );
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * The hold line: what is still needed to keep position, or how clear they are.
 *
 * Zero gets its own wording. At kickoff nothing has been scored and the field
 * average is zero too, so the difference is zero, and "holding, 0 clear" reads
 * as a bug.
 */
export function describeHold(holdFromHere: number): string {
  if (holdFromHere > 0) return t('live_rank.hold_needs', { count: holdFromHere });
  if (holdFromHere === 0) return t('live_rank.hold_level');
  return t('live_rank.holding_clear', { count: Math.abs(holdFromHere) });
}
