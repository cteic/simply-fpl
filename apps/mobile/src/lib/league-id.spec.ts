import { describe, expect, it } from 'vitest';

import { parseLeagueId } from './league-id';

describe('parseLeagueId', () => {
  it('reads a plain league ID', () => {
    expect(parseLeagueId('145092')).toBe(145092);
  });

  it('reads the first value when the param repeats', () => {
    expect(parseLeagueId(['145092', '7'])).toBe(145092);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['zero', '0'],
    ['negative', '-5'],
    ['trailing text', '12abc'],
    ['decimal', '1.5'],
    ['leading zero', '0123'],
    ['too long', '12345678901'],
  ])('rejects a %s ID', (_label, raw) => {
    expect(parseLeagueId(raw)).toBeNull();
  });
});
