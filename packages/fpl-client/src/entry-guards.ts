import type {
  FplEntryChipPlay,
  FplEntryHistory,
  FplEntryHistoryRow,
  FplEntryPastSeason,
  FplEntryTransfer,
} from '@simplyfpl/types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isArrayOf<T>(value: unknown, guard: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(guard);
}

// Rank fields are left unchecked on purpose: FPL leaves them null while a
// gameweek is still being ranked, and nothing here should reject a live row.
function isHistoryRow(value: unknown): value is FplEntryHistoryRow {
  return (
    isRecord(value) &&
    typeof value['event'] === 'number' &&
    typeof value['points'] === 'number' &&
    typeof value['total_points'] === 'number' &&
    typeof value['event_transfers'] === 'number' &&
    typeof value['event_transfers_cost'] === 'number' &&
    typeof value['points_on_bench'] === 'number'
  );
}

function isPastSeason(value: unknown): value is FplEntryPastSeason {
  return (
    isRecord(value) &&
    typeof value['season_name'] === 'string' &&
    typeof value['total_points'] === 'number'
  );
}

function isChipPlay(value: unknown): value is FplEntryChipPlay {
  return (
    isRecord(value) &&
    typeof value['name'] === 'string' &&
    typeof value['time'] === 'string' &&
    typeof value['event'] === 'number'
  );
}

export function isFplEntryHistory(value: unknown): value is FplEntryHistory {
  return (
    isRecord(value) &&
    isArrayOf(value['current'], isHistoryRow) &&
    isArrayOf(value['past'], isPastSeason) &&
    isArrayOf(value['chips'], isChipPlay)
  );
}

export function isFplEntryTransfer(value: unknown): value is FplEntryTransfer {
  return (
    isRecord(value) &&
    typeof value['element_in'] === 'number' &&
    typeof value['element_in_cost'] === 'number' &&
    typeof value['element_out'] === 'number' &&
    typeof value['element_out_cost'] === 'number' &&
    typeof value['entry'] === 'number' &&
    typeof value['event'] === 'number' &&
    typeof value['time'] === 'string'
  );
}

export function isFplEntryTransfers(value: unknown): value is FplEntryTransfer[] {
  return isArrayOf(value, isFplEntryTransfer);
}
