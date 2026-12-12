import { describe, expect, it } from 'vitest';

import { nameSimilarity } from './entity-resolvers';
import {
  pairPlayersToGameweeks,
  parseCohorts,
  parseGameweekMentions,
  parseGameweeks,
  parseIntents,
  parseRequestedGameweeks,
  parseUnsupportedStats,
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
    expect(parseCohorts('overall')).toEqual(['overall']);
  });

  it('does not resolve the legendary cohort, which the archive duplicates', () => {
    // var/cohorts/README.md records it as a duplicate of the top 1000, so
    // answering about it would state the top 1000's mean as a top-100 figure.
    expect(parseCohorts('the legendary cohort')).toEqual([]);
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

describe('parseGameweeks on a season suffix', () => {
  it('does not read the second half of a season name as a gameweek', () => {
    // "2025-26" normalises to "2025 26". Reading the 26 returned a real
    // gameweek 26 row as an exact answer to a question about the season.
    expect(parseGameweeks('how many points did Haaland score in the 2025-26 season')).toEqual([]);
    expect(parseGameweeks('what was the last gameweek of the 2025-26 season')).toEqual([]);
  });

  it('still reads a gameweek that precedes the marker', () => {
    expect(parseGameweeks('the 12th gameweek')).toEqual([12]);
    expect(parseGameweeks('12 gameweek')).toEqual([12]);
  });

  it('reads an ordinal before a two-word game week marker', () => {
    expect(parseGameweeks('the 12th game week')).toEqual([12]);
    expect(parseRequestedGameweeks('Haaland in the 45th game week')).toEqual([45]);
  });

  it('still reads an explicit gameweek inside a season question', () => {
    expect(parseGameweeks('gw26 of the 2025-26 season')).toEqual([26]);
  });
});

describe('parseUnsupportedStats', () => {
  it('names the statistics the index does not hold', () => {
    expect(parseUnsupportedStats("what was Haaland's xG in gameweek 12")).toEqual([
      'expected goals (xG)',
    ]);
    expect(parseUnsupportedStats('expected assists')).toEqual(['expected assists (xA)']);
    expect(parseUnsupportedStats('defensive contributions')).toEqual(['defensive contributions']);
    expect(parseUnsupportedStats('his ICT index')).toEqual(['the ICT index']);
  });

  it('stays quiet for statistics the index does hold', () => {
    expect(parseUnsupportedStats('how many points did Haaland score in gameweek 12')).toEqual([]);
    expect(parseUnsupportedStats('how many goals and assists')).toEqual([]);
  });
});

describe('pairPlayersToGameweeks', () => {
  const available = [11, 12];

  it('gives each player the gameweek named after their own name', () => {
    // "Compare Salah in GW11 with Haaland in GW12"
    const pairs = pairPlayersToGameweeks(
      [
        { playerIds: [381], tokenIndex: 1 },
        { playerIds: [430], tokenIndex: 5 },
      ],
      [
        { gameweek: 11, tokenIndex: 3 },
        { gameweek: 12, tokenIndex: 7 },
      ],
      available
    );
    expect(pairs).toEqual([
      { playerId: 381, gameweek: 11 },
      { playerId: 430, gameweek: 12 },
    ]);
  });

  it('shares a single gameweek between every named player', () => {
    // "Salah and Haaland in GW12"
    const pairs = pairPlayersToGameweeks(
      [
        { playerIds: [381], tokenIndex: 0 },
        { playerIds: [430], tokenIndex: 2 },
      ],
      [{ gameweek: 12, tokenIndex: 4 }],
      available
    );
    expect(pairs).toEqual([
      { playerId: 381, gameweek: 12 },
      { playerId: 430, gameweek: 12 },
    ]);
  });

  it('gives one player every gameweek the question names', () => {
    // "Compare gw11 and gw12 for Haaland"
    const pairs = pairPlayersToGameweeks(
      [{ playerIds: [430], tokenIndex: 5 }],
      [
        { gameweek: 11, tokenIndex: 1 },
        { gameweek: 12, tokenIndex: 3 },
      ],
      available
    );
    expect(pairs).toEqual([
      { playerId: 430, gameweek: 11 },
      { playerId: 430, gameweek: 12 },
    ]);
  });

  it('falls back to every gameweek for a player given none of their own', () => {
    // "Compare Haaland in GW11 and GW12 with Salah": Salah has no week at all.
    const pairs = pairPlayersToGameweeks(
      [
        { playerIds: [430], tokenIndex: 1 },
        { playerIds: [381], tokenIndex: 7 },
      ],
      [
        { gameweek: 11, tokenIndex: 3 },
        { gameweek: 12, tokenIndex: 5 },
      ],
      available
    );
    expect(pairs.filter((pair) => pair.playerId === 430)).toHaveLength(2);
    expect(pairs.filter((pair) => pair.playerId === 381)).toHaveLength(2);
  });

  it('does not fall back for a player named again who already has a week', () => {
    // "Compare Haaland in GW11 with Salah in GW12. Did Haaland score more?"
    const pairs = pairPlayersToGameweeks(
      [
        { playerIds: [430], tokenIndex: 1 },
        { playerIds: [381], tokenIndex: 5 },
        { playerIds: [430], tokenIndex: 10 },
      ],
      [
        { gameweek: 11, tokenIndex: 3 },
        { gameweek: 12, tokenIndex: 7 },
      ],
      available
    );
    expect(pairs).toEqual([
      { playerId: 430, gameweek: 11 },
      { playerId: 381, gameweek: 12 },
    ]);
  });

  it('keeps a week shared by a group within that group', () => {
    // "Compare Salah and Haaland in GW11 with Haaland in GW12"
    const pairs = pairPlayersToGameweeks(
      [
        { playerIds: [381], tokenIndex: 1 },
        { playerIds: [430], tokenIndex: 3 },
        { playerIds: [430], tokenIndex: 7 },
      ],
      [
        { gameweek: 11, tokenIndex: 5 },
        { gameweek: 12, tokenIndex: 9 },
      ],
      available
    );
    expect(pairs).toEqual([
      { playerId: 381, gameweek: 11 },
      { playerId: 430, gameweek: 11 },
      { playerId: 430, gameweek: 12 },
    ]);
  });

  it('gives each week to the next player when every week comes first', () => {
    // "In GW11, how many points did Haaland score, and in GW12, how many did Salah score?"
    const pairs = pairPlayersToGameweeks(
      [
        { playerIds: [430], tokenIndex: 6 },
        { playerIds: [381], tokenIndex: 14 },
      ],
      [
        { gameweek: 11, tokenIndex: 1 },
        { gameweek: 12, tokenIndex: 10 },
      ],
      available
    );
    expect(pairs).toEqual([
      { playerId: 430, gameweek: 11 },
      { playerId: 381, gameweek: 12 },
    ]);
  });

  it('gives a week said before the first name to that player', () => {
    // "In GW11 Haaland scored, and Salah in GW12?"
    const pairs = pairPlayersToGameweeks(
      [
        { playerIds: [430], tokenIndex: 2 },
        { playerIds: [381], tokenIndex: 5 },
      ],
      [
        { gameweek: 11, tokenIndex: 1 },
        { gameweek: 12, tokenIndex: 7 },
      ],
      available
    );
    expect(pairs).toEqual([
      { playerId: 430, gameweek: 11 },
      { playerId: 381, gameweek: 12 },
    ]);
  });

  it('keeps a repeated gameweek position when pairing', () => {
    const pairs = pairPlayersToGameweeks(
      [
        { playerIds: [381], tokenIndex: 0 },
        { playerIds: [430], tokenIndex: 6 },
      ],
      parseGameweekMentions('Salah in GW11 and GW12 with Haaland in GW12'),
      available
    );
    expect(pairs).toEqual([
      { playerId: 381, gameweek: 11 },
      { playerId: 381, gameweek: 12 },
      { playerId: 430, gameweek: 12 },
    ]);
  });

  it('treats one gameweek named twice as shared', () => {
    // "Salah in GW12 and Haaland in GW12"
    const pairs = pairPlayersToGameweeks(
      [
        { playerIds: [381], tokenIndex: 0 },
        { playerIds: [430], tokenIndex: 4 },
      ],
      [
        { gameweek: 12, tokenIndex: 2 },
        { gameweek: 12, tokenIndex: 6 },
      ],
      available
    );
    expect(pairs).toEqual([
      { playerId: 381, gameweek: 12 },
      { playerId: 430, gameweek: 12 },
    ]);
  });

  it('ignores a gameweek the archive does not hold', () => {
    const pairs = pairPlayersToGameweeks(
      [{ playerIds: [430], tokenIndex: 0 }],
      [{ gameweek: 45, tokenIndex: 2 }],
      available
    );
    expect(pairs).toEqual([]);
  });

  it('pairs nothing when the question names no player or no gameweek', () => {
    expect(pairPlayersToGameweeks([], [{ gameweek: 12, tokenIndex: 0 }], available)).toEqual([]);
    expect(pairPlayersToGameweeks([{ playerIds: [430], tokenIndex: 0 }], [], available)).toEqual(
      []
    );
  });
});

describe('parseGameweekMentions', () => {
  it('records where each gameweek was named', () => {
    expect(parseGameweekMentions('Compare Salah in GW11 with Haaland in GW12')).toEqual([
      { gameweek: 11, tokenIndex: 3 },
      { gameweek: 12, tokenIndex: 7 },
    ]);
  });

  it('keeps every position of a gameweek named twice', () => {
    expect(parseGameweekMentions('Salah in GW11 and GW12 with Haaland in GW12')).toEqual([
      { gameweek: 11, tokenIndex: 2 },
      { gameweek: 12, tokenIndex: 4 },
      { gameweek: 12, tokenIndex: 8 },
    ]);
    expect(parseRequestedGameweeks('Salah in GW11 and GW12 with Haaland in GW12')).toEqual([
      11, 12,
    ]);
  });

  it('reads a number attached to any gameweek word', () => {
    expect(parseGameweeks('points in gameweek12')).toEqual([12]);
    expect(parseGameweeks('points in week12')).toEqual([12]);
    expect(parseGameweeks('points in matchweek12')).toEqual([12]);
    expect(parseRequestedGameweeks('How many points did Haaland score in gameweek45?')).toEqual([
      45,
    ]);
  });

  it('records a marker followed by its number', () => {
    expect(parseGameweekMentions('points in gameweek 12')).toEqual([
      { gameweek: 12, tokenIndex: 2 },
    ]);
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
