import type { CaptainCall, RivalProfile, RivalProfileResponse } from '@simplyfpl/types';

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
const ARRAY_FIELDS = ['favouriteCaptains', 'chipsUsed', 'chipsLeft', 'flaggedStarters'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || typeof value === 'number';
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
    ARRAY_FIELDS.every((field) => Array.isArray(value[field]))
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
