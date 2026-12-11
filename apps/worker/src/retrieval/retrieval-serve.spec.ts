import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import {
  DEFAULT_LIMIT,
  handleRetrievalSearch,
  MAX_LIMIT,
  parseLimit,
  type RetrievalResponse,
  type RetrievalSearchBody,
} from './serve';

const feature = await loadFeature('./retrieval-serve.feature');

function asSearchBody(response: RetrievalResponse): RetrievalSearchBody {
  const { body } = response;
  if (!('citations' in body)) {
    throw new Error(`expected a search body, got ${JSON.stringify(body)}`);
  }
  return body;
}

describeFeature(feature, ({ Scenario }) => {
  Scenario("A question about a player's gameweek returns cited facts", ({ When, Then, And }) => {
    let response: RetrievalResponse;

    When(
      'the worker is asked to retrieve "How many points did Haaland score in gameweek 12?"',
      () => {
        response = handleRetrievalSearch('How many points did Haaland score in gameweek 12?', null);
      }
    );

    Then('the status is 200', () => {
      expect(response.status).toBe(200);
    });

    And('the top citation is "player-gameweek:430:12"', () => {
      expect(asSearchBody(response).citations[0]?.id).toBe('player-gameweek:430:12');
    });

    And('the confidence is "exact"', () => {
      expect(asSearchBody(response).confidence).toBe('exact');
    });

    And('the grounding block names the chunk ids', () => {
      expect(asSearchBody(response).grounding).toContain('(player-gameweek:430:12)');
    });
  });

  Scenario('The resolved slots are reported alongside the facts', ({ When, Then, And }) => {
    let response: RetrievalResponse;

    When('the worker is asked to retrieve "What did the top 10k average in gameweek 12?"', () => {
      response = handleRetrievalSearch('What did the top 10k average in gameweek 12?', null);
    });

    Then('the resolved gameweeks are 12', () => {
      expect(asSearchBody(response).resolved.gameweeks).toEqual([12]);
    });

    And('the resolved cohorts include "top_10k"', () => {
      expect(asSearchBody(response).resolved.cohorts).toContain('top_10k');
    });
  });

  Scenario('A question the archive cannot answer returns no citations', ({ When, Then, And }) => {
    let response: RetrievalResponse;

    When('the worker is asked to retrieve "What is the capital of Mongolia?"', () => {
      response = handleRetrievalSearch('What is the capital of Mongolia?', null);
    });

    Then('the status is 200', () => {
      expect(response.status).toBe(200);
    });

    And('there are no citations', () => {
      expect(asSearchBody(response).citations).toHaveLength(0);
    });

    And('the confidence is "none"', () => {
      expect(asSearchBody(response).confidence).toBe('none');
    });

    And('the grounding block tells the model to say it does not know', () => {
      expect(asSearchBody(response).grounding).toContain('do not have the data to answer it');
    });
  });

  Scenario(
    'A statistic the archive does not record is listed as unavailable',
    ({ When, Then, And }) => {
      let response: RetrievalResponse;

      When('the worker is asked to retrieve "What was Haaland\'s xG in gameweek 12?"', () => {
        response = handleRetrievalSearch("What was Haaland's xG in gameweek 12?", null);
      });

      Then('there are no citations', () => {
        expect(asSearchBody(response).citations).toHaveLength(0);
      });

      And('the unavailable figures include "expected goals (xG)"', () => {
        expect(asSearchBody(response).unavailable).toContain('expected goals (xG)');
      });
    }
  );

  Scenario('A missing query is rejected', ({ When, Then }) => {
    let response: RetrievalResponse;

    When('the worker is asked to retrieve ""', () => {
      response = handleRetrievalSearch('', null);
    });

    Then('the status is 400', () => {
      expect(response.status).toBe(400);
    });
  });

  Scenario('The number of facts returned is capped', ({ When, Then }) => {
    let response: RetrievalResponse;

    When('the worker is asked to retrieve "Haaland" with a limit of 500', () => {
      response = handleRetrievalSearch('Haaland', '500');
    });

    Then('at most 20 citations are returned', () => {
      expect(parseLimit('500')).toBe(MAX_LIMIT);
      expect(asSearchBody(response).citations.length).toBeLessThanOrEqual(MAX_LIMIT);
    });
  });

  Scenario('A limit that is not a positive integer falls back to the default', ({ When, Then }) => {
    let response: RetrievalResponse;

    When('the worker is asked to retrieve "Haaland" with a limit of "nonsense"', () => {
      response = handleRetrievalSearch('Haaland', 'nonsense');
    });

    Then('at most 8 citations are returned', () => {
      expect(parseLimit('nonsense')).toBe(DEFAULT_LIMIT);
      expect(asSearchBody(response).citations.length).toBeLessThanOrEqual(DEFAULT_LIMIT);
    });
  });
});
