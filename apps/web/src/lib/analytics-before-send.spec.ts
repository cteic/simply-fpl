import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { CaptureResult } from 'posthog-js';
import { expect } from 'vitest';

import { sanitizeCaptureResult } from './analytics';

const feature = await loadFeature('./analytics-before-send.feature');

function makeEvent(properties: Record<string, string>): CaptureResult {
  return { uuid: 'test-uuid', event: 'page_viewed', properties };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('A head-to-head page event loses both team IDs', ({ Given, And, When, Then }) => {
    const properties: Record<string, string> = {};
    let result: CaptureResult | null = null;

    Given('an event with "$current_url" "https://simplyfpl.com/h2h/123/456?gw=5#top"', () => {
      properties.$current_url = 'https://simplyfpl.com/h2h/123/456?gw=5#top';
    });
    And('the event has "$pathname" "/h2h/123/456"', () => {
      properties.$pathname = '/h2h/123/456';
    });
    When('the before_send hook runs', () => {
      result = sanitizeCaptureResult(makeEvent(properties));
    });
    Then('"$current_url" is "https://simplyfpl.com/h2h/:id/:id"', () => {
      expect(result?.properties.$current_url).toBe('https://simplyfpl.com/h2h/:id/:id');
    });
    And('"$pathname" is "/h2h/:id/:id"', () => {
      expect(result?.properties.$pathname).toBe('/h2h/:id/:id');
    });
  });

  Scenario(
    'A rivals page event loses the league ID everywhere it appears',
    ({ Given, And, When, Then }) => {
      const properties: Record<string, string> = {};
      const setOnce: Record<string, string> = {};
      let result: CaptureResult | null = null;

      Given('an event with "$current_url" "https://simplyfpl.com/rivals/789"', () => {
        properties.$current_url = 'https://simplyfpl.com/rivals/789';
      });
      And('the event has "$referrer" "https://simplyfpl.com/rivals/789"', () => {
        properties.$referrer = 'https://simplyfpl.com/rivals/789';
      });
      And('the event has "$prev_pageview_pathname" "/rivals/789"', () => {
        properties.$prev_pageview_pathname = '/rivals/789';
      });
      And('the event sets once "$initial_current_url" "https://simplyfpl.com/rivals/789"', () => {
        setOnce.$initial_current_url = 'https://simplyfpl.com/rivals/789';
      });
      When('the before_send hook runs', () => {
        result = sanitizeCaptureResult({ ...makeEvent(properties), $set_once: setOnce });
      });
      Then('"$current_url" is "https://simplyfpl.com/rivals/:id"', () => {
        expect(result?.properties.$current_url).toBe('https://simplyfpl.com/rivals/:id');
      });
      And('"$referrer" is "https://simplyfpl.com/rivals/:id"', () => {
        expect(result?.properties.$referrer).toBe('https://simplyfpl.com/rivals/:id');
      });
      And('"$prev_pageview_pathname" is "/rivals/:id"', () => {
        expect(result?.properties.$prev_pageview_pathname).toBe('/rivals/:id');
      });
      And('the set-once "$initial_current_url" is "https://simplyfpl.com/rivals/:id"', () => {
        expect(result?.$set_once?.$initial_current_url).toBe('https://simplyfpl.com/rivals/:id');
      });
    }
  );

  Scenario('Non-URL properties and direct traffic are left alone', ({ Given, And, When, Then }) => {
    const properties: Record<string, string> = {};
    let result: CaptureResult | null = null;

    Given('an event with "$current_url" "https://simplyfpl.com/"', () => {
      properties.$current_url = 'https://simplyfpl.com/';
    });
    And('the event has "$referrer" "$direct"', () => {
      properties.$referrer = '$direct';
    });
    And('the event has "gameweek" "12"', () => {
      properties.gameweek = '12';
    });
    When('the before_send hook runs', () => {
      result = sanitizeCaptureResult(makeEvent(properties));
    });
    Then('"$current_url" is "https://simplyfpl.com/"', () => {
      expect(result?.properties.$current_url).toBe('https://simplyfpl.com/');
    });
    And('"$referrer" is "$direct"', () => {
      expect(result?.properties.$referrer).toBe('$direct');
    });
    And('"gameweek" is "12"', () => {
      expect(result?.properties.gameweek).toBe('12');
    });
  });

  Scenario('A dropped event stays dropped', ({ Given, When, Then }) => {
    let input: CaptureResult | null = makeEvent({});
    let result: CaptureResult | null = makeEvent({});

    Given('no event', () => {
      input = null;
    });
    When('the before_send hook runs', () => {
      result = sanitizeCaptureResult(input);
    });
    Then('the hook returns null', () => {
      expect(result).toBeNull();
    });
  });
});
