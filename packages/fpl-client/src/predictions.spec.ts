import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { PredictionRound } from '@simplyfpl/types';

import type { Inputs } from './test/prediction-fixtures';
import {
  archiveInputs,
  build,
  numberList,
  question,
  reversed,
  subLeague,
  syntheticInputs,
} from './test/prediction-fixtures';

const feature = await loadFeature('./predictions.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    "The captain question uses the league's most-captained player",
    ({ Given, When, Then, And }) => {
      let inputs: Inputs;
      let round: PredictionRound;
      Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
        inputs = archiveInputs(gw);
      });
      When('I build the prediction round', () => {
        round = build(inputs);
      });
      Then(
        'the round has {number} questions and locks at {string}',
        (_ctx, count: number, locksAt: string) => {
          expect(round.questions).toHaveLength(count);
          expect(round.questions.map((roundQuestion) => roundQuestion.template)).toEqual([
            'captain_over_under',
            'league_top_scorer',
            'head_to_head',
            'differential',
            'clean_sheet',
          ]);
          expect(round.locksAt).toBe(locksAt);
          expect(round.leagueId).toBe(inputs.league.league.id);
        }
      );
      And('the captain question is about {string}', (_ctx, name: string) => {
        const captain = question(round, 'captain_over_under');
        expect(captain.player.webName).toBe(name);
        expect(captain.optionIds).toEqual(['over', 'under']);
      });
      And(
        'it is captained by {number} of {number} managers',
        (_ctx, captainedBy: number, leagueSize: number) => {
          const captain = question(round, 'captain_over_under');
          expect(captain.captainedBy).toBe(captainedBy);
          expect(captain.leagueSize).toBe(leagueSize);
        }
      );
      And('the captain line is {number} points', (_ctx, line: number) => {
        expect(question(round, 'captain_over_under').line).toBe(line);
      });
    }
  );

  Scenario(
    'The top scorer question offers the top four of the league table',
    ({ Given, When, Then }) => {
      let inputs: Inputs;
      let round: PredictionRound;
      Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
        inputs = archiveInputs(gw);
      });
      When('I build the prediction round', () => {
        round = build(inputs);
      });
      Then('the top scorer question offers entries {string}', (_ctx, entries: string) => {
        const topScorer = question(round, 'league_top_scorer');
        expect(topScorer.managers.map((manager) => manager.entry)).toEqual(numberList(entries));
        expect(topScorer.optionIds).toEqual(numberList(entries).map(String));
      });
    }
  );

  Scenario(
    'The head to head pairs the closest neighbours in the table',
    ({ Given, When, Then }) => {
      let inputs: Inputs;
      let round: PredictionRound;
      Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
        inputs = archiveInputs(gw);
      });
      When('I build the prediction round', () => {
        round = build(inputs);
      });
      Then('the head to head is between entries {string}', (_ctx, entries: string) => {
        const headToHead = question(round, 'head_to_head');
        expect(headToHead.managers.map((manager) => manager.entry)).toEqual(numberList(entries));
      });
    }
  );

  Scenario(
    'The differential is a player almost nobody in the league owns',
    ({ Given, When, Then, And }) => {
      let inputs: Inputs;
      let round: PredictionRound;
      Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
        inputs = archiveInputs(gw);
      });
      When('I build the prediction round', () => {
        round = build(inputs);
      });
      Then('the differential question is about {string}', (_ctx, name: string) => {
        expect(question(round, 'differential').player.webName).toBe(name);
      });
      And(
        '{number} of {number} managers own that player',
        (_ctx, ownedBy: number, leagueSize: number) => {
          const differential = question(round, 'differential');
          expect(differential.ownedBy).toBe(ownedBy);
          expect(differential.leagueSize).toBe(leagueSize);
          expect(differential.player.element).not.toBe(
            question(round, 'captain_over_under').player.element
          );
        }
      );
    }
  );

  Scenario(
    'The clean sheet question uses the defence the league owns most',
    ({ Given, When, Then }) => {
      let inputs: Inputs;
      let round: PredictionRound;
      Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
        inputs = archiveInputs(gw);
      });
      When('I build the prediction round', () => {
        round = build(inputs);
      });
      Then(
        'the clean sheet question is about {string}, away in fixture {number}',
        (_ctx, team: string, fixtureId: number) => {
          const cleanSheet = question(round, 'clean_sheet');
          expect(cleanSheet.teamName).toBe(team);
          expect(cleanSheet.isHome).toBe(false);
          expect(cleanSheet.fixtureId).toBe(fixtureId);
        }
      );
    }
  );

  Scenario('The same inputs always give the same round', ({ Given, When, And, Then }) => {
    let inputs: Inputs;
    let round: PredictionRound;
    let again: PredictionRound;
    Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
      inputs = archiveInputs(gw);
    });
    When('I build the prediction round', () => {
      round = build(inputs);
    });
    And('I build it again with every input list in reverse order', () => {
      again = build(reversed(inputs));
    });
    Then('both rounds are identical', () => {
      expect(again).toEqual(round);
      expect(JSON.stringify(again)).toBe(JSON.stringify(round));
      expect(build(inputs)).toEqual(round);
    });
  });

  Scenario('A different league gets a different round', ({ Given, When, And, Then }) => {
    let inputs: Inputs;
    let round: PredictionRound;
    let smaller: PredictionRound;
    Given('the archived league at the gameweek {number} deadline', (_ctx, gw: number) => {
      inputs = archiveInputs(gw);
    });
    When('I build the prediction round', () => {
      round = build(inputs);
    });
    And(
      'I build a round for only the {number} lowest entry ids in that league',
      (_ctx, size: number) => {
        smaller = build(subLeague(inputs, size));
      }
    );
    Then(
      'the smaller round counts captaincy and ownership out of {number} managers',
      (_ctx, size: number) => {
        expect(question(smaller, 'captain_over_under').leagueSize).toBe(size);
        expect(question(smaller, 'differential').leagueSize).toBe(size);
        expect(question(smaller, 'league_top_scorer').managers).toHaveLength(4);
      }
    );
    And('the two rounds differ', () => {
      expect(smaller.questions).not.toEqual(round.questions);
    });
  });

  Scenario('A league of one manager has no manager questions', ({ Given, When, Then }) => {
    let inputs: Inputs;
    let round: PredictionRound;
    Given(
      'a league of {number} managers at the gameweek {number} deadline',
      (_ctx, managers: number) => {
        inputs = syntheticInputs(managers);
      }
    );
    When('I build the prediction round', () => {
      round = build(inputs);
    });
    Then('the round has only the templates {string}', (_ctx, templates: string) => {
      expect(round.questions.map((roundQuestion) => roundQuestion.template).join(', ')).toBe(
        templates
      );
    });
  });
});
