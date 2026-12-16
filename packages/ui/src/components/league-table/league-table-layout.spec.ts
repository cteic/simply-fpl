import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { FONT_FAMILIES } from '../../theme/font-families.native';
import { ROW_PADDING_X, YOU_ROW_INSET } from './league-table-layout';

const feature = await loadFeature('./src/components/league-table/league-table-layout.feature');

const world = { inset: 0, family: '' };

describeFeature(feature, ({ Scenario }) => {
  Scenario("The YOU row's accent bar does not push its rank right", ({ Given, When, Then }) => {
    Given("the manager's own row with its accent bar", () => {
      expect(YOU_ROW_INSET.borderLeftWidth).toBeGreaterThan(0);
    });
    When('its left inset is measured', () => {
      world.inset = YOU_ROW_INSET.borderLeftWidth + YOU_ROW_INSET.paddingLeft;
    });
    Then('it equals the left padding of every other row', () => {
      expect(world.inset).toBe(ROW_PADDING_X);
    });
  });

  Scenario(
    'Numbers with no font weight still use DM Mono on the phone',
    ({ Given, When, Then }) => {
      Given('the native font families', () => {});
      When('the mono family is read', () => {
        world.family = FONT_FAMILIES.mono;
      });
      Then('it names the "DMMono-Regular" face rather than a CSS font stack', () => {
        expect(world.family).toBe('DMMono-Regular');
      });
    }
  );
});
