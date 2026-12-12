import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { buildGroundingBlock } from './ground';
import type { SeasonRetriever } from './search';
import { getSeasonRetriever } from './season-retriever-singleton';
import type { RetrievalResult } from './types';

const feature = await loadFeature('./retrieval.feature');

/** Element ids in the 2025-26 archive. */
const HAALAND = 430;
const SALAH = 381;

interface PairingCase {
  title: string;
  asked: string;
  facts: string;
  /** Each expected row as [element id, gameweek]. */
  rows: [number, number][];
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    "A player's gameweek is retrieved by name and gameweek number",
    ({ Given, When, Then, And }) => {
      let retriever: SeasonRetriever;
      let result: RetrievalResult;

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "How many points did Haaland score in gameweek 12?"', () => {
        result = retriever.searchSync('How many points did Haaland score in gameweek 12?');
      });

      Then('the top fact is the player-gameweek chunk for player 430 in gameweek 12', () => {
        expect(result.chunks[0]?.chunk.id).toBe(`player-gameweek:${HAALAND}:12`);
      });

      And('the confidence is "exact"', () => {
        expect(result.confidence).toBe('exact');
      });

      And('the fact text states the points he scored', () => {
        expect(result.chunks[0]?.chunk.text).toContain('scored 2 points in gameweek 12');
      });
    }
  );

  Scenario(
    "A gameweek's highest scorer comes from a precomputed ranking",
    ({ Given, When, Then, And }) => {
      let retriever: SeasonRetriever;
      let result: RetrievalResult;

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "Who was the top scorer in gameweek 12?"', () => {
        result = retriever.searchSync('Who was the top scorer in gameweek 12?');
      });

      Then('the top fact is the top-scorers chunk for gameweek 12', () => {
        expect(result.chunks[0]?.chunk.id).toBe('gameweek-top-scorers:12');
      });

      And('the confidence is "exact"', () => {
        expect(result.confidence).toBe('exact');
      });
    }
  );

  Scenario("A cohort's average is retrieved for the named cohort only", ({ Given, When, Then }) => {
    let retriever: SeasonRetriever;
    let result: RetrievalResult;

    Given('the season retriever over the archive', () => {
      retriever = getSeasonRetriever();
    });

    When('I ask "What did the top 10k average in gameweek 12?"', () => {
      result = retriever.searchSync('What did the top 10k average in gameweek 12?');
    });

    Then('the top fact is the cohort chunk for "top_10k" in gameweek 12', () => {
      expect(result.chunks[0]?.chunk.id).toBe('cohort-gameweek:top_10k:12');
    });
  });

  Scenario(
    'A gameweek the archive does not hold returns no evidence',
    ({ Given, When, Then, And }) => {
      let retriever: SeasonRetriever;
      let result: RetrievalResult;

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "How many points did Haaland score in gameweek 45?"', () => {
        result = retriever.searchSync('How many points did Haaland score in gameweek 45?');
      });

      Then('no facts are returned', () => {
        expect(result.chunks).toHaveLength(0);
      });

      And('the confidence is "none"', () => {
        expect(result.confidence).toBe('none');
      });
    }
  );

  Scenario(
    'A question with nothing to do with the archive returns no evidence',
    ({ Given, When, Then, And }) => {
      let retriever: SeasonRetriever;
      let result: RetrievalResult;

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "What is the capital of Mongolia?"', () => {
        result = retriever.searchSync('What is the capital of Mongolia?');
      });

      Then('no facts are returned', () => {
        expect(result.chunks).toHaveLength(0);
      });

      And('the confidence is "none"', () => {
        expect(result.confidence).toBe('none');
      });
    }
  );

  Scenario('A name the archive spells differently still resolves', ({ Given, When, Then }) => {
    let retriever: SeasonRetriever;
    let result: RetrievalResult;

    Given('the season retriever over the archive', () => {
      retriever = getSeasonRetriever();
    });

    When('I ask "Tell me Erling Haland\'s GW12 score"', () => {
      result = retriever.searchSync("Tell me Erling Haland's GW12 score");
    });

    Then('the top fact is the player-gameweek chunk for player 430 in gameweek 12', () => {
      expect(result.chunks[0]?.chunk.id).toBe(`player-gameweek:${HAALAND}:12`);
    });
  });

  Scenario('A club name is not mistaken for a player surname', ({ Given, When, Then, And }) => {
    let retriever: SeasonRetriever;
    let result: RetrievalResult;

    Given('the season retriever over the archive', () => {
      retriever = getSeasonRetriever();
    });

    When('I ask "What was the result of Arsenal against Spurs in gameweek 12?"', () => {
      result = retriever.searchSync('What was the result of Arsenal against Spurs in gameweek 12?');
    });

    Then('the top fact is a fixture chunk', () => {
      expect(result.chunks[0]?.chunk.metadata.kind).toBe('fixture');
    });

    And('the fact text states the score line', () => {
      expect(result.chunks[0]?.chunk.text).toContain('Arsenal 4-1 Spurs');
    });
  });

  Scenario(
    'Retrieved facts become a grounding block the model can quote',
    ({ Given, When, Then, And }) => {
      let retriever: SeasonRetriever;
      let block = '';

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "How many points did Haaland score in gameweek 12?"', () => {
        block = buildGroundingBlock(
          retriever.searchSync('How many points did Haaland score in gameweek 12?'),
          retriever.season
        );
      });

      Then('the grounding block lists the facts with their chunk ids', () => {
        expect(block).toContain('[1] (player-gameweek:430:12)');
      });

      And('the grounding block tells the model to answer only from those facts', () => {
        expect(block).toContain('only from the numbered facts above');
      });
    }
  );

  Scenario(
    'The grounding block names the only season the archive covers',
    ({ Given, When, Then, And }) => {
      let retriever: SeasonRetriever;
      let block = '';

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "How many points did Haaland score in gameweek 12?"', () => {
        block = buildGroundingBlock(
          retriever.searchSync('How many points did Haaland score in gameweek 12?'),
          retriever.season
        );
      });

      Then('the block says the facts are from the 2025-26 season', () => {
        expect(block).toContain('Every fact above is from the 2025-26 season');
      });

      And('the block says the archive does not hold the current season', () => {
        expect(block).toContain('does not hold the current season');
      });
    }
  );

  Scenario('An empty result turns into a refusal instruction', ({ Given, When, Then, And }) => {
    let retriever: SeasonRetriever;
    let block = '';

    Given('the season retriever over the archive', () => {
      retriever = getSeasonRetriever();
    });

    When('I ask "What is the capital of Mongolia?"', () => {
      block = buildGroundingBlock(
        retriever.searchSync('What is the capital of Mongolia?'),
        retriever.season
      );
    });

    Then('the grounding block tells the model to say it does not know', () => {
      expect(block).toContain('do not have the data to answer it');
    });

    And('the grounding block contains no numbered facts', () => {
      expect(block).not.toContain('[1]');
    });
  });
  Scenario(
    "A club's top scorer is that club's player, not the league's",
    ({ Given, When, Then, And }) => {
      let retriever: SeasonRetriever;
      let result: RetrievalResult;

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "Who was Burnley\'s top scorer in gameweek 12?"', () => {
        result = retriever.searchSync("Who was Burnley's top scorer in gameweek 12?");
      });

      Then('the top fact is a club top-scorers chunk for Burnley', () => {
        expect(result.chunks[0]?.chunk.metadata.kind).toBe('club-gameweek-top-scorers');
        expect(result.chunks[0]?.chunk.metadata.teamName).toBe('Burnley');
      });

      And('the fact names only Burnley players', () => {
        // The league-wide top ten for this gameweek names nobody from Burnley,
        // so answering from it would name a player at another club.
        expect(result.chunks[0]?.chunk.text).toContain('Burnley scorers:');
      });
    }
  );

  Scenario(
    "A club's away result is found as readily as a home one",
    ({ Given, When, Then, And }) => {
      let retriever: SeasonRetriever;
      let result: RetrievalResult;

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "What was the Everton result in gameweek 12?"', () => {
        // Everton played away at Man Utd in gameweek 12.
        result = retriever.searchSync('What was the Everton result in gameweek 12?');
      });

      Then('the top fact is a fixture chunk', () => {
        expect(result.chunks[0]?.chunk.metadata.kind).toBe('fixture');
      });

      And('the fact text mentions Everton', () => {
        expect(result.chunks[0]?.chunk.text).toContain('Everton');
      });
    }
  );

  Scenario(
    'A statistic the archive does not hold is named as unavailable',
    ({ Given, When, Then, And }) => {
      let retriever: SeasonRetriever;
      let block = '';

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "How many points and what xG did Haaland get in gameweek 12?"', () => {
        block = buildGroundingBlock(
          retriever.searchSync('How many points and what xG did Haaland get in gameweek 12?'),
          retriever.season
        );
      });

      Then('the grounding block says expected goals are not recorded', () => {
        expect(block).toContain('does not record expected goals (xG)');
      });

      And('the grounding block still carries the points fact', () => {
        // A points row is a legitimate source for points, so a mixed question
        // keeps its evidence; only the missing figure is ruled out.
        expect(block).toContain('scored 2 points in gameweek 12');
      });
    }
  );

  Scenario(
    'A question only about a statistic the archive does not hold gets no facts',
    ({ Given, When, Then, And }) => {
      let retriever: SeasonRetriever;
      let result: RetrievalResult;

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "What was Haaland\'s xG in gameweek 12?"', () => {
        result = retriever.searchSync("What was Haaland's xG in gameweek 12?");
      });

      Then('no facts are returned', () => {
        expect(result.chunks).toHaveLength(0);
      });

      And('the confidence is "none"', () => {
        expect(result.confidence).toBe('none');
      });

      And('the grounding block says expected goals are not recorded', () => {
        expect(buildGroundingBlock(result, retriever.season)).toContain(
          'does not record expected goals (xG)'
        );
      });
    }
  );

  Scenario('A cohort the archive only duplicates is declined', ({ Given, When, Then, And }) => {
    let retriever: SeasonRetriever;
    let result: RetrievalResult;

    Given('the season retriever over the archive', () => {
      retriever = getSeasonRetriever();
    });

    When('I ask "How did the legendary cohort score in gameweek 24?"', () => {
      result = retriever.searchSync('How did the legendary cohort score in gameweek 24?');
    });

    Then('no facts are returned', () => {
      expect(result.chunks).toHaveLength(0);
    });

    And('the confidence is "none"', () => {
      expect(result.confidence).toBe('none');
    });
  });

  Scenario(
    'Each named player keeps the gameweek the question gave them',
    ({ Given, When, Then }) => {
      let retriever: SeasonRetriever;
      let result: RetrievalResult;

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When('I ask "Compare Salah in GW11 with Haaland in GW12" limited to 2 facts', () => {
        result = retriever.searchSync('Compare Salah in GW11 with Haaland in GW12', 2);
      });

      Then('the facts are Salah in gameweek 11 and Haaland in gameweek 12', () => {
        // The pairing lives in word order. Without it the selector produced
        // all four combinations and returned two Salah rows.
        expect(result.chunks.map((scored) => scored.chunk.id)).toEqual([
          `player-gameweek:${SALAH}:11`,
          `player-gameweek:${HAALAND}:12`,
        ]);
      });
    }
  );

  Scenario('One gameweek named for two players applies to both', ({ Given, When, Then }) => {
    let retriever: SeasonRetriever;
    let result: RetrievalResult;

    Given('the season retriever over the archive', () => {
      retriever = getSeasonRetriever();
    });

    When('I ask "Salah and Haaland in GW12" limited to 2 facts', () => {
      result = retriever.searchSync('Salah and Haaland in GW12', 2);
    });

    Then('the facts are Salah in gameweek 12 and Haaland in gameweek 12', () => {
      expect(result.chunks.map((scored) => scored.chunk.id).sort()).toEqual([
        `player-gameweek:${SALAH}:12`,
        `player-gameweek:${HAALAND}:12`,
      ]);
    });
  });

  /** A three-fact pairing question and the player-gameweek rows it must return. */
  const pairingScenario = ({ title, asked, facts, rows }: PairingCase): void => {
    Scenario(title, ({ Given, When, Then }) => {
      let retriever: SeasonRetriever;
      let result: RetrievalResult;

      Given('the season retriever over the archive', () => {
        retriever = getSeasonRetriever();
      });

      When(`I ask "${asked}" limited to 3 facts`, () => {
        result = retriever.searchSync(asked, 3);
      });

      Then(`the facts are ${facts}`, () => {
        const expected = rows.map(([player, gw]) => `player-gameweek:${player}:${gw}`);
        expect(result.chunks.map((scored) => scored.chunk.id).sort()).toEqual(expected.sort());
      });
    });
  };

  pairingScenario({
    title: 'A player named twice keeps both of their gameweeks',
    asked: 'Compare Haaland in GW11 with Salah in GW12 and Haaland in GW13',
    facts: 'Haaland in gameweeks 11 and 13 and Salah in gameweek 12',
    rows: [
      [HAALAND, 11],
      [HAALAND, 13],
      [SALAH, 12],
    ],
  });

  pairingScenario({
    title: 'A gameweek named again for a second player belongs to both',
    asked: 'Compare Salah in GW11 and GW12 with Haaland in GW12',
    facts: 'Salah in gameweeks 11 and 12 and Haaland in gameweek 12',
    rows: [
      [SALAH, 11],
      [SALAH, 12],
      [HAALAND, 12],
    ],
  });

  pairingScenario({
    title: 'A gameweek shared by a group stays with that group',
    asked: 'Compare Salah and Haaland in GW11 with Haaland in GW12',
    facts: 'Salah in gameweek 11 and Haaland in gameweeks 11 and 12',
    rows: [
      [SALAH, 11],
      [HAALAND, 11],
      [HAALAND, 12],
    ],
  });

  pairingScenario({
    title: 'A misspelt repeat of a player keeps its own gameweek',
    asked: 'Compare Haaland in GW11 with Salah in GW12 and Haland in GW13',
    facts: 'Haaland in gameweeks 11 and 13 and Salah in gameweek 12',
    rows: [
      [HAALAND, 11],
      [HAALAND, 13],
      [SALAH, 12],
    ],
  });
});
