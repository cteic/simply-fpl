import type {
  CaptainCall,
  FplEntryChipPlay,
  RivalCaptainCount,
  RivalProfile,
  RivalProfileResponse,
} from '@simplyfpl/types';

const CONFIDENCES: readonly unknown[] = ['likely', 'hard-to-call'];
const REASONS: readonly unknown[] = ['loyal-most-owned', 'repeat-last', 'highest-expected', null];
const NUMBER_FIELDS = [
  'entryId',
  'gameweeksPlayed',
  'captainLoyalty',
  'hitRate',
  'templateScore',
  'setAndForget',
  'freeTransfersEstimate',
] as const;
const NULLABLE_NUMBER_FIELDS = ['lastCaptain', 'hitsWhenBehind', 'transferTiming'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || typeof value === 'number';
}

function isArrayOf<T>(value: unknown, guard: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(guard);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}

function isCaptainCount(value: unknown): value is RivalCaptainCount {
  return isRecord(value) && isNumber(value['element']) && isNumber(value['count']);
}

function isChipPlay(value: unknown): value is FplEntryChipPlay {
  return (
    isRecord(value) &&
    isString(value['name']) &&
    isString(value['time']) &&
    isNumber(value['event'])
  );
}

function isCaptainCall(value: unknown): value is CaptainCall {
  return (
    isRecord(value) &&
    isNullableNumber(value['element']) &&
    REASONS.includes(value['reason']) &&
    CONFIDENCES.includes(value['confidence'])
  );
}

function isRivalProfile(value: unknown): value is RivalProfile {
  return (
    isRecord(value) &&
    NUMBER_FIELDS.every((field) => typeof value[field] === 'number') &&
    NULLABLE_NUMBER_FIELDS.every((field) => isNullableNumber(value[field])) &&
    isArrayOf(value['chipsUsed'], isChipPlay) &&
    isArrayOf(value['chipsLeft'], isString) &&
    isArrayOf(value['favouriteCaptains'], isCaptainCount) &&
    isArrayOf(value['flaggedStarters'], isNumber)
  );
}

export function isRivalProfileResponse(value: unknown): value is RivalProfileResponse {
  return (
    isRecord(value) &&
    typeof value['entryId'] === 'number' &&
    isNullableNumber(value['gw']) &&
    isRivalProfile(value['profile']) &&
    isCaptainCall(value['captainCall'])
  );
}
