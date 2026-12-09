import { describe, expect, it } from 'vitest';

import { getSeasonRetriever } from './season-retriever-singleton';

/**
 * Regression cover for questions the keyed selectors used to answer wrongly.
 *
 * Each case names the archived 2025-26 row it depends on, so a regenerated
 * index that moves the figure fails here rather than in a user's answer.
 */
describe('SeasonRetriever keyed selection', () => {
  const retriever = getSeasonRetriever();

  function ids(question: string, limit?: number): string[] {
    return retriever.searchSync(question, limit).chunks.map((scored) => scored.chunk.id);
  }

  it("finds a club's fixture when the club played away", () => {
    // Burnley (3) were away at Nott'm Forest in gameweek 33, fixture 329.
    expect(ids('What was the Burnley result in GW33?', 1)).toEqual(['fixture:329']);
  });

  it('ranks a named club before truncating its top scorers', () => {
    const result = retriever.searchSync("Who was Burnley's top scorer in GW12?");
    expect(result.chunks[0]?.chunk.id).toBe('gameweek-top-scorers:12:team:3');
    expect(result.chunks[0]?.chunk.text).toContain(
      'The highest-scoring Burnley player in gameweek 12'
    );
    expect(result.chunks[0]?.chunk.text).toContain('Estève (Defender, Burnley) with 3 points');
  });

  it('keeps the league-wide ranking when no club is named', () => {
    expect(ids('Who was the top scorer in gameweek 12?')[0]).toBe('gameweek-top-scorers:12');
  });

  it('resolves a spelling variant alongside an exactly matched name', () => {
    const top = ids('Compare Salah and Håland in GW12').slice(0, 2);
    expect(top).toEqual(['player-gameweek:381:12', 'player-gameweek:430:12']);
  });

  it('does not read the season suffix as a gameweek', () => {
    const found = ids(
      'How many points did Haaland score in the last gameweek of the 2025–26 season?'
    );
    expect(found).not.toContain('player-gameweek:430:26');
  });

  it("does not present the capture-time price as a gameweek's price", () => {
    const result = retriever.searchSync("What was Raya's price in gameweek 1?");
    const gameweek = result.chunks.find((scored) => scored.chunk.id === 'player-gameweek:1:1');
    expect(gameweek?.chunk.text).not.toContain('Price');
    const season = result.chunks.find((scored) => scored.chunk.id === 'player-season:1');
    expect(season?.chunk.text).toContain('when the archive was captured at the end of the season');
  });

  it('does not label the legendary proxy cohort as the top 100', () => {
    const text = retriever.searchSync('What did the legendary cohort average in gameweek 22?')
      .chunks[0]?.chunk.text;
    expect(text).toContain('duplicates the top 1k');
    expect(text).not.toContain('legendary (top 100)');
  });
});
