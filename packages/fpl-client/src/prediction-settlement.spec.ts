import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { PredictionAnswers, PredictionRound, PredictionSettlement } from '@simplyfpl/types';

import { countPredictionStreak, scorePredictionAnswers } from './prediction-settlement';
import type { Inputs } from './test/prediction-fixtures';
import {
  answersFrom,
  archiveInputs,
  build,
  describeOutcomes,
  liveElement,
  numberList,
  question,
  settle,
  syntheticInputs,
} from './test/prediction-fixtures';

const feature = await loadFeature('./prediction-settlement.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('A replayed gameweek settles every template', ({ Given, And, When, Then }) => {
    let inputs: Inputs;
    let round: PredictionRound;
    let settlement: PredictionSettlement;
    Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
      inputs = archiveInputs(gw);
    });
    And('the prediction round is built', () => {
      round = build(inputs);
    });
    When('I settle the round with the archived results', () => {
      settlement = settle(round, inputs);
    });
    Then('the outcomes are {string}', (_ctx, outcomes: string) => {
      expect(describeOutcomes(settlement)).toBe(outcomes);
      expect(settlement.outcomes.map((outcome) => outcome.questionId)).toEqual(
        round.questions.map((roundQuestion) => roundQuestion.id)
      );
    });
    And('the settlement is complete', () => {
      expect(settlement.complete).toBe(true);
    });
  });

  Scenario('A second replayed gameweek settles the other way', ({ Given, And, When, Then }) => {
    let inputs: Inputs;
    let round: PredictionRound;
    let settlement: PredictionSettlement;
    Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
      inputs = archiveInputs(gw);
    });
    And('the prediction round is built', () => {
      round = build(inputs);
    });
    When('I settle the round with the archived results', () => {
      settlement = settle(round, inputs);
    });
    Then('the outcomes are {string}', (_ctx, outcomes: string) => {
      expect(describeOutcomes(settlement)).toBe(outcomes);
    });
    And('the settlement is complete', () => {
      expect(settlement.complete).toBe(true);
    });
  });

  Scenario(
    'A postponed fixture voids the questions that depend on it',
    ({ Given, And, When, Then }) => {
      let inputs: Inputs;
      let round: PredictionRound;
      let settlement: PredictionSettlement;
      Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
        inputs = archiveInputs(gw);
      });
      And('the prediction round is built', () => {
        round = build(inputs);
      });
      And('fixture {number} is dropped from the gameweek', (_ctx, fixtureId: number) => {
        expect(question(round, 'captain_over_under').fixtureIds).toEqual([fixtureId]);
        inputs = {
          ...inputs,
          fixtures: inputs.fixtures.filter((candidate) => candidate.id !== fixtureId),
        };
      });
      When('I settle the round with the archived results', () => {
        settlement = settle(round, inputs);
      });
      Then('the outcomes are {string}', (_ctx, outcomes: string) => {
        expect(describeOutcomes(settlement)).toBe(outcomes);
      });
      And('the settlement is complete', () => {
        expect(settlement.complete).toBe(true);
      });
      And('a player who gave every correct answer scores {number}', (_ctx, score: number) => {
        const answers: PredictionAnswers = {};
        for (const outcome of settlement.outcomes) {
          const [correct] = outcome.status === 'settled' ? outcome.correctOptionIds : ['over'];
          if (correct !== undefined) answers[outcome.questionId] = correct;
        }
        expect(scorePredictionAnswers(settlement, answers)).toBe(score);
      });
    }
  );

  Scenario(
    'A fixture moved to a later gameweek voids its question',
    ({ Given, And, When, Then }) => {
      let inputs: Inputs;
      let round: PredictionRound;
      let settlement: PredictionSettlement;
      Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
        inputs = archiveInputs(gw);
      });
      And('the prediction round is built', () => {
        round = build(inputs);
      });
      And(
        'fixture {number} is moved to gameweek {number}',
        (_ctx, fixtureId: number, gw: number) => {
          inputs = {
            ...inputs,
            fixtures: inputs.fixtures.map((candidate) =>
              candidate.id === fixtureId
                ? { ...candidate, event: gw, finished: false, team_h_score: null }
                : candidate
            ),
          };
        }
      );
      When('I settle the round with the archived results', () => {
        settlement = settle(round, inputs);
      });
      Then('the outcomes are {string}', (_ctx, outcomes: string) => {
        expect(describeOutcomes(settlement)).toBe(outcomes);
      });
    }
  );

  Scenario('Managers level on points are both correct', ({ Given, And, When, Then }) => {
    let inputs: Inputs;
    let round: PredictionRound;
    let settlement: PredictionSettlement;
    Given(
      'a league of {number} managers at the gameweek {number} deadline',
      (_ctx, managers: number) => {
        inputs = syntheticInputs(managers);
      }
    );
    And('the prediction round is built', () => {
      round = build(inputs);
    });
    And(
      'entries {string} both score {number} in the gameweek',
      (_ctx, entries: string, points: number) => {
        const level = numberList(entries);
        inputs = {
          ...inputs,
          standingsAfter: inputs.standingsAfter.map((row) =>
            level.includes(row.entry) ? { ...row, event_total: points } : row
          ),
        };
      }
    );
    When('I settle the round', () => {
      settlement = settle(round, inputs);
    });
    Then('the outcomes are {string}', (_ctx, outcomes: string) => {
      expect(describeOutcomes(settlement)).toBe(outcomes);
    });
  });

  Scenario("A midfielder's clean sheet is not a return", ({ Given, And, When, Then }) => {
    let inputs: Inputs;
    let round: PredictionRound;
    let settlement: PredictionSettlement;
    Given(
      'a league of {number} managers at the gameweek {number} deadline',
      (_ctx, managers: number) => {
        inputs = syntheticInputs(managers);
      }
    );
    And('the prediction round is built', () => {
      round = build(inputs);
    });
    And('the differential player keeps a clean sheet without a goal or an assist', () => {
      const { element } = question(round, 'differential').player;
      inputs = {
        ...inputs,
        live: {
          elements: inputs.live.elements.map((candidate) =>
            candidate.id === element
              ? liveElement(element, { clean_sheets: 1, total_points: 3 })
              : candidate
          ),
        },
      };
    });
    When('I settle the round', () => {
      settlement = settle(round, inputs);
    });
    Then('the outcomes are {string}', (_ctx, outcomes: string) => {
      expect(describeOutcomes(settlement)).toBe(outcomes);
    });
  });

  Scenario('A question waits while its fixture is not final', ({ Given, And, When, Then }) => {
    let inputs: Inputs;
    let round: PredictionRound;
    let settlement: PredictionSettlement;
    Given(
      'a league of {number} managers at the gameweek {number} deadline',
      (_ctx, managers: number) => {
        inputs = syntheticInputs(managers);
      }
    );
    And('the prediction round is built', () => {
      round = build(inputs);
    });
    And('fixture {number} has not finished', (_ctx, fixtureId: number) => {
      inputs = {
        ...inputs,
        fixtures: inputs.fixtures.map((candidate) =>
          candidate.id === fixtureId ? { ...candidate, finished: false } : candidate
        ),
      };
    });
    When('I settle the round', () => {
      settlement = settle(round, inputs);
    });
    Then('the outcomes are {string}', (_ctx, outcomes: string) => {
      expect(describeOutcomes(settlement)).toBe(outcomes);
    });
    And('the settlement is not complete', () => {
      expect(settlement.complete).toBe(false);
    });
  });

  Scenario(
    'A fixture added after the round was built keeps its player waiting',
    ({ Given, And, When, Then }) => {
      let inputs: Inputs;
      let round: PredictionRound;
      let settlement: PredictionSettlement;
      Given(
        'a league of {number} managers at the gameweek {number} deadline',
        (_ctx, managers: number) => {
          inputs = syntheticInputs(managers);
        }
      );
      And('the prediction round is built', () => {
        round = build(inputs);
      });
      And(
        'unfinished fixture {number} joins the gameweek for teams {string}',
        (_ctx, fixtureId: number, teams: string) => {
          const [base] = inputs.fixtures;
          const [home, away] = numberList(teams);
          if (!base || home === undefined || away === undefined) {
            throw new Error('the added fixture needs a template fixture and two teams');
          }
          const added = {
            ...base,
            id: fixtureId,
            team_h: home,
            team_a: away,
            team_h_score: null,
            team_a_score: null,
            finished: false,
            finished_provisional: false,
          };
          inputs = { ...inputs, fixtures: [...inputs.fixtures, added] };
        }
      );
      When('I settle the round', () => {
        settlement = settle(round, inputs);
      });
      Then('the outcomes are {string}', (_ctx, outcomes: string) => {
        expect(describeOutcomes(settlement)).toBe(outcomes);
      });
      And('the settlement is not complete', () => {
        expect(settlement.complete).toBe(false);
      });
    }
  );

  Scenario('A manager who left the league voids their question', ({ Given, And, When, Then }) => {
    let inputs: Inputs;
    let round: PredictionRound;
    let settlement: PredictionSettlement;
    Given(
      'a league of {number} managers at the gameweek {number} deadline',
      (_ctx, managers: number) => {
        inputs = syntheticInputs(managers);
      }
    );
    And('the prediction round is built', () => {
      round = build(inputs);
    });
    And('entry {number} has left the league', (_ctx, entry: number) => {
      inputs = {
        ...inputs,
        standingsAfter: inputs.standingsAfter.filter((row) => row.entry !== entry),
      };
    });
    When('I settle the round', () => {
      settlement = settle(round, inputs);
    });
    Then('the outcomes are {string}', (_ctx, outcomes: string) => {
      expect(describeOutcomes(settlement)).toBe(outcomes);
    });
  });

  Scenario('Each correct answer scores one point', ({ Given, And, When, Then }) => {
    let inputs: Inputs;
    let round: PredictionRound;
    let settlement: PredictionSettlement;
    let answers: PredictionAnswers;
    Given(
      'a league of {number} managers at the gameweek {number} deadline',
      (_ctx, managers: number) => {
        inputs = syntheticInputs(managers);
      }
    );
    And('the prediction round is built', () => {
      round = build(inputs);
    });
    When('I settle the round', () => {
      settlement = settle(round, inputs);
    });
    And('a player answers {string}', (_ctx, listed: string) => {
      answers = answersFrom(round, listed);
    });
    Then('the player scores {number}', (_ctx, score: number) => {
      expect(scorePredictionAnswers(settlement, answers)).toBe(score);
    });
  });

  Scenario(
    'A streak counts consecutive gameweeks with three or more correct',
    ({ Given, Then }) => {
      let scores: number[];
      Given('weekly scores of {string}', (_ctx, listed: string) => {
        scores = numberList(listed);
      });
      Then('the streak is {number}', (_ctx, streak: number) => {
        expect(countPredictionStreak(scores)).toBe(streak);
      });
    }
  );

  Scenario('A poor latest gameweek ends the streak', ({ Given, Then }) => {
    let scores: number[];
    Given('weekly scores of {string}', (_ctx, listed: string) => {
      scores = numberList(listed);
    });
    Then('the streak is {number}', (_ctx, streak: number) => {
      expect(countPredictionStreak(scores)).toBe(streak);
    });
  });
});
