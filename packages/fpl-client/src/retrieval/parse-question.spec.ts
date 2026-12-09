import { describe, expect, it } from 'vitest';

import { nameSimilarity } from './entity-resolvers';
import {
  parseCohorts,
  parseGameweeks,
  parseIntents,
  parseRequestedGameweeks,
} from './parse-question';
import { normalizeText } from './tokenize';

/**
 * Unit cover for the slot parser.
 *
 * These are the decisions retrieval accuracy actually turns on, so they are
 * asserted directly rather than only through the end-to-end eval.
 */
describe('normalizeText', () => {
  it('strips case, punctuation and diacritics', () => {
    expect(normalizeText("Erling Håland's GW12 score!")).toBe('erling haland s gw12 score');
  });

  it('collapses runs of whitespace', () => {
    expect(normalizeText('  top   10k   ')).toBe('top 10k');
  });
});

describe('parseGameweeks', () => {
  it('reads a gameweek behind any of the usual markers', () => {
    expect(parseGameweeks('gw12')).toEqual([12]);
    expect(parseGameweeks('gameweek 12')).toEqual([12]);
    expect(parseGameweeks('week 12')).toEqual([12]);
    expect(parseGameweeks('matchweek 12')).toEqual([12]);
    expect(parseGameweeks('GW 12')).toEqual([12]);
  });

  it('does not read a season suffix as a gameweek', () => {
    expect(parseGameweeks('the last gameweek of the 2025-26 season')).toEqual([]);
    expect(parseGameweeks('the last gameweek of 2025/2026')).toEqual([]);
    expect(parseGameweeks('gameweek 26 of 2025-26')).toEqual([26]);
    expect(parseGameweeks('GW26')).toEqual([26]);
  });

  it('reads more than one gameweek', () => {
    expect(parseGameweeks('compare gw3 and gw17')).toEqual([3, 17]);
  });

  it('ignores a bare number when nothing marks it as a gameweek', () => {
    // Otherwise "how did my 12 players do" silently becomes gameweek 12.
    expect(parseGameweeks('how did my 12 players do')).toEqual([]);
  });

  it('drops gameweeks outside the season', () => {
    expect(parseGameweeks('gameweek 45')).toEqual([]);
    expect(parseGameweeks('gameweek 0')).toEqual([]);
  });

  it('still reports an out-of-season gameweek as one the question asked for', () => {
    // The retriever needs this to tell "no such gameweek" apart from
    // "no gameweek mentioned" and decline instead of answering about the season.
    expect(parseRequestedGameweeks('gameweek 45')).toEqual([45]);
    expect(parseRequestedGameweeks('who should I captain')).toEqual([]);
  });
});

describe('parseCohorts', () => {
  it('reads each cohort label', () => {
    expect(parseCohorts('top 10k')).toEqual(['top_10k']);
    expect(parseCohorts('top 1k')).toEqual(['top_1k']);
    expect(parseCohorts('the legendary cohort')).toEqual(['legendary']);
    expect(parseCohorts('overall')).toEqual(['overall']);
  });

  it('does not read "top 100k" as "top 10k"', () => {
    expect(parseCohorts('top 100k')).toEqual(['top_100k']);
  });

  it('leaves "the average manager score" to the gameweek figure', () => {
    // The published gameweek average and the sampled overall cohort mean are
    // different numbers, and the published one answers that question.
    expect(parseCohorts('what was the average manager score')).toEqual([]);
  });
});

describe('parseIntents', () => {
  it('recognises a question about a gameweek top scorer', () => {
    expect(parseIntents('who was the top scorer in gameweek 12')).toContain('gameweek-top-scorers');
  });

  it('recognises a fixture question however the verb is phrased', () => {
    for (const question of [
      'how did Burnley play Man City in gw33',
      'what was the Burnley result in gw33',
      'did Burnley beat Man City',
      'Burnley vs Man City',
    ]) {
      expect(parseIntents(question)).toContain('fixture-result');
    }
  });

  it('recognises a plain points question', () => {
    expect(parseIntents('how many points did Haaland score')).toContain('player-gameweek-points');
  });
});

describe('nameSimilarity', () => {
  it('scores a real spelling variant high enough to match', () => {
    // Håland and Haaland are both current transliterations, not typos.
    expect(nameSimilarity('haland', 'haaland')).toBeGreaterThan(0.75);
  });

  it('scores a common misspelling high enough to match', () => {
    expect(nameSimilarity('salahh', 'salah')).toBeGreaterThan(0.65);
  });

  it('keeps a club name away from a surname that shares its ending', () => {
    // Unpadded trigrams scored this pair 0.67, the same as haland/haaland, and
    // "arsenal" matched the striker Strand Larsen. Padding is what separates them.
    expect(nameSimilarity('arsenal', 'larsen')).toBeLessThan(0.5);
  });

  it('scores identical names as 1', () => {
    expect(nameSimilarity('haaland', 'haaland')).toBe(1);
  });

  it('scores unrelated names near 0', () => {
    expect(nameSimilarity('haaland', 'mongolia')).toBeLessThan(0.2);
  });
});
