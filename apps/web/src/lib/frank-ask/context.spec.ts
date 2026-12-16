import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { buildSystemParts } from './context';

const feature = await loadFeature('./context.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    "no block of Frank's system prompt is marked for the prompt cache",
    ({ Given, When, Then, And }) => {
      let parts: ReturnType<typeof buildSystemParts> = [];
      let input: Parameters<typeof buildSystemParts>[0];

      Given("weekly context, the asker's team and retrieved facts", () => {
        input = {
          weeklyContext: 'Captain picks: Salah',
          enrichedContext: 'Squad: Raya, Saliba, Palmer',
          grounding: 'Fact 1: Haaland scored 2 goals in gameweek 12.',
          retrievedFacts: [],
        };
      });

      When('Frank builds the system prompt', () => {
        parts = buildSystemParts(input);
      });

      Then('the prompt holds the weekly context, the team and the facts', () => {
        const text = parts.map((part) => part.text).join('\n');
        expect(text).toContain('Captain picks: Salah');
        expect(text).toContain('Squad: Raya, Saliba, Palmer');
        expect(text).toContain('Haaland scored 2 goals');
      });

      And('no block carries cache_control', () => {
        for (const part of parts) {
          expect(part.cache_control).toBeUndefined();
        }
      });
    }
  );
});
