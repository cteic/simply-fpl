import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { buildGroundingBlock } from './ground';
import type { SeasonRetriever } from './search';
import { getSeasonRetriever } from './season-retriever-singleton';
import type { RetrievalResult } from './types';

const feature = await loadFeature('./retrieval.feature');

/** Haaland's element id in the 2025-26 archive. */
const HAALAND = 430;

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
});
