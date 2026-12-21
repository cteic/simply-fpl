import { describe, expect, it } from 'vitest';

import { t } from '@simplyfpl/i18n';

import { leagueGaps } from './league-gaps';

describe('league standings notes', () => {
  it('describes a tie in either direction without claiming a lead', () => {
    const above = { name: 'Ali', gap: 0 };
    const below = { name: 'Sam', gap: 0 };
    expect(leagueGaps({ above, below }, t)).toEqual(['level with Ali', 'level with Sam']);
  });

  it('reports the gaps in table order and omits unavailable neighbours', () => {
    const above = { name: 'Ali', gap: 3 };
    const below = { name: 'Sam', gap: 2 };
    expect(leagueGaps({ above, below }, t)).toEqual(['3 behind Ali', '2 clear of Sam']);
    expect(leagueGaps({ above: null, below: null }, t)).toEqual([]);
  });
});
