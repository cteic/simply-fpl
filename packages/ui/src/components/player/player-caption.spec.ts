import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { denseCaption } from './player-caption';
import type { DenseCaption } from './player-caption';

const feature = await loadFeature('./src/components/player/player-caption.feature');

interface CaptionWorld {
  detail: string | undefined;
  ownershipPercent: number | undefined;
  ownershipPartial: boolean;
  caption: DenseCaption | null;
}

const world: CaptionWorld = {
  detail: undefined,
  ownershipPercent: undefined,
  ownershipPartial: false,
  caption: null,
};

function buildCaption() {
  world.caption = denseCaption(world.detail, world.ownershipPercent, world.ownershipPartial);
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Club, status and ownership split across two lines', ({ Given, When, Then, And }) => {
    Given('a starter at "ARS · TBP" owned by 35.2% of managers', () => {
      world.detail = 'ARS · TBP';
      world.ownershipPercent = 35.2;
      world.ownershipPartial = false;
    });
    When('the dense caption is built', buildCaption);
    Then('the first line reads "ARS · TBP"', () => {
      expect(world.caption?.detail).toBe('ARS · TBP');
    });
    And('the second line reads "35%"', () => {
      expect(world.caption?.ownership).toBe('35%');
    });
  });

  Scenario(
    'Partial ownership keeps its marker on the second line',
    ({ Given, When, Then, And }) => {
      Given('a starter at "LIV" owned by 20.4% of managers, partially sampled', () => {
        world.detail = 'LIV';
        world.ownershipPercent = 20.4;
        world.ownershipPartial = true;
      });
      When('the dense caption is built', buildCaption);
      Then('the first line reads "LIV"', () => {
        expect(world.caption?.detail).toBe('LIV');
      });
      And('the second line reads "~20%"', () => {
        expect(world.caption?.ownership).toBe('~20%');
      });
    }
  );

  Scenario('No ownership leaves a single line', ({ Given, When, Then, And }) => {
    Given('a starter at "MCI · TBP" with no ownership figure', () => {
      world.detail = 'MCI · TBP';
      world.ownershipPercent = undefined;
      world.ownershipPartial = false;
    });
    When('the dense caption is built', buildCaption);
    Then('the first line reads "MCI · TBP"', () => {
      expect(world.caption?.detail).toBe('MCI · TBP');
    });
    And('there is no second line', () => {
      expect(world.caption?.ownership).toBeNull();
    });
  });
});
