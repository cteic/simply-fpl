import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { RivalProfileResponse, Tier } from '@simplyfpl/types';

import {
  claimTeaserRival,
  currentSeasonStartYear,
  gateRivalDossier,
  readTeaserRival,
  resetTeaserMemory,
  resolveRivalDossierAccess,
  type RivalDossier,
  type RivalDossierAccess,
  type TeaserStorage,
} from './rival-dossier';

const feature = await loadFeature('./rival-dossier.feature');

const USER = 'user-a';
const OTHER_USER = 'user-b';

function makeStorage(): TeaserStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

/** Reads work, writes throw: a browser whose storage quota is spent. */
function makeFullStorage(held: Record<string, string> = {}): TeaserStorage {
  return {
    getItem: (key) => held[key] ?? null,
    setItem: () => {
      throw new Error('quota exceeded');
    },
  };
}

function makeBlockedStorage(): TeaserStorage {
  return {
    getItem: () => {
      throw new Error('storage blocked');
    },
    setItem: () => {
      throw new Error('storage blocked');
    },
  };
}

function makeResponse(entryId: number): RivalProfileResponse {
  return {
    entryId,
    gw: 15,
    profile: {
      entryId,
      gameweeksPlayed: 14,
      captainLoyalty: 0.8,
      favouriteCaptains: [{ element: 1, count: 11 }],
      lastCaptain: 1,
      hitRate: 0.25,
      hitsWhenBehind: null,
      templateScore: 30,
      chipsUsed: [],
      chipsLeft: ['wildcard'],
      setAndForget: 0.4,
      transferTiming: null,
      flaggedStarters: [],
      freeTransfersEstimate: 1,
    },
    captainCall: { element: 1, reason: 'loyal-most-owned', confidence: 'likely' },
  };
}

interface OpenInput {
  tier: Tier;
  userId: string;
  gw: number;
  rivalEntryId: number;
}

type Step = (name: string, fn: () => void) => void;

describeFeature(feature, ({ Scenario, BeforeEachScenario }) => {
  let storage: TeaserStorage | null;
  let tier: Tier;
  let access: RivalDossierAccess;
  let dossier: RivalDossier;

  BeforeEachScenario(() => {
    storage = makeStorage();
    tier = 'free';
    resetTeaserMemory();
  });

  /** What the hook does when a row opens: free users take or meet the slot. */
  function open({ tier: openTier, userId, gw, rivalEntryId }: OpenInput): RivalDossierAccess {
    const teaserEntryId =
      openTier === 'free' ? claimTeaserRival({ userId, gw, rivalEntryId }, storage) : null;
    return resolveRivalDossierAccess({ tier: openTier, rivalEntryId, teaserEntryId });
  }

  function givenFreeUnopened(Given: Step): void {
    Given('a user on the free tier who has opened no dossier this gameweek', () => {
      tier = 'free';
    });
  }

  function givenFreeOpened501(Given: Step): void {
    Given('a user on the free tier who has opened rival 501 in gameweek 15', () => {
      tier = 'free';
      open({ tier, userId: USER, gw: 15, rivalEntryId: 501 });
    });
  }

  function givenTier(Given: Step, name: Tier): void {
    Given(`a user on the ${name} tier`, () => {
      tier = name;
    });
  }

  function whenOpened(When: Step, rivalEntryId: number, gw?: number): void {
    const suffix = gw === undefined ? '' : ` in gameweek ${gw}`;
    When(`they open the dossier for rival ${rivalEntryId}${suffix}`, () => {
      access = open({ tier, userId: USER, gw: gw ?? 15, rivalEntryId });
    });
  }

  function whenCutDown(When: Step, rivalEntryId: number): void {
    When(`the Worker's response for rival ${rivalEntryId} is cut down to their tier`, () => {
      access = open({ tier, userId: USER, gw: 15, rivalEntryId });
      dossier = gateRivalDossier(makeResponse(rivalEntryId), access);
    });
  }

  function canSeeCall(step: Step, expected: boolean): void {
    step(`they ${expected ? 'can' : 'cannot'} see the captain call`, () => {
      expect(access.canViewCaptainCall).toBe(expected);
    });
  }

  function canSeeProfile(step: Step, expected: boolean): void {
    step(`they ${expected ? 'can' : 'cannot'} see the full profile`, () => {
      expect(access.canViewProfile).toBe(expected);
    });
  }

  function canSeePlan(step: Step, expected: boolean): void {
    step(`they ${expected ? 'can' : 'cannot'} see Frank's plan`, () => {
      expect(access.canViewPlan).toBe(expected);
    });
  }

  Scenario(
    'A free user sees the captain call for the first rival they open',
    ({ Given, When, Then, And }) => {
      givenFreeUnopened(Given);
      whenOpened(When, 501);
      canSeeCall(Then, true);
      canSeeProfile(And, false);
      And('the upgrade on offer is pro', () => {
        expect(access.upgradeTo).toBe('pro');
      });
    }
  );

  Scenario("A free user's second rival in a gameweek is locked", ({ Given, When, Then, And }) => {
    givenFreeOpened501(Given);
    whenOpened(When, 502, 15);
    canSeeCall(Then, false);
    And('rival 501 still holds the free slot for gameweek 15', () => {
      expect(readTeaserRival({ userId: USER, gw: 15 }, storage)).toBe(501);
    });
  });

  Scenario('A new gameweek frees the slot', ({ Given, When, Then, And }) => {
    givenFreeOpened501(Given);
    whenOpened(When, 502, 16);
    canSeeCall(Then, true);
    And('rival 502 holds the free slot for gameweek 16', () => {
      expect(readTeaserRival({ userId: USER, gw: 16 }, storage)).toBe(502);
      expect(readTeaserRival({ userId: USER, gw: 15 }, storage)).toBeNull();
    });
  });

  Scenario('The free slot is kept per user', ({ Given, When, Then }) => {
    givenFreeOpened501(Given);
    When('a different user opens the dossier for rival 502 in gameweek 15', () => {
      access = open({ tier, userId: OTHER_USER, gw: 15, rivalEntryId: 502 });
    });
    canSeeCall(Then, true);
  });

  Scenario(
    'A pro user sees the profile and captain call for every rival',
    ({ Given, When, Then, And }) => {
      givenTier(Given, 'pro');
      whenOpened(When, 502);
      canSeeCall(Then, true);
      canSeeProfile(And, true);
      canSeePlan(And, false);
      And('the upgrade on offer is ultimate', () => {
        expect(access.upgradeTo).toBe('ultimate');
      });
    }
  );

  Scenario('An ultimate user sees everything', ({ Given, When, Then, And }) => {
    givenTier(Given, 'ultimate');
    whenOpened(When, 502);
    canSeeCall(Then, true);
    canSeeProfile(And, true);
    canSeePlan(And, true);
    And('there is no upgrade on offer', () => {
      expect(access.upgradeTo).toBeNull();
    });
  });

  Scenario("The profile is removed from a free user's dossier", ({ Given, When, Then, And }) => {
    givenFreeUnopened(Given);
    whenCutDown(When, 501);
    Then('the dossier carries the captain call', () => {
      expect(dossier.captainCall?.element).toBe(1);
      expect(dossier.gw).toBe(15);
    });
    And('the dossier carries no profile', () => {
      expect(dossier.profile).toBeNull();
    });
  });

  Scenario(
    'A locked dossier carries neither the call nor the profile',
    ({ Given, When, Then, And }) => {
      givenFreeOpened501(Given);
      whenCutDown(When, 502);
      Then('the dossier carries no captain call', () => {
        expect(dossier.captainCall).toBeNull();
      });
      And('the dossier carries no profile', () => {
        expect(dossier.profile).toBeNull();
      });
    }
  );

  function givenBlockedStorage(Given: Step): void {
    Given('a user on the free tier whose browser blocks storage', () => {
      tier = 'free';
      storage = makeBlockedStorage();
    });
  }

  function givenNoStorage(Given: Step): void {
    Given('a user on the free tier on a device with no storage', () => {
      tier = 'free';
      storage = null;
    });
  }

  function andOpened501(And: Step): void {
    And('they have opened the dossier for rival 501 in gameweek 15', () => {
      open({ tier, userId: USER, gw: 15, rivalEntryId: 501 });
    });
  }

  Scenario('Blocked storage still lets a free user open one rival', ({ Given, When, Then }) => {
    givenBlockedStorage(Given);
    whenOpened(When, 501, 15);
    canSeeCall(Then, true);
  });

  Scenario(
    'Blocked storage still limits a free user to one rival',
    ({ Given, And, When, Then }) => {
      givenBlockedStorage(Given);
      andOpened501(And);
      whenOpened(When, 502, 15);
      canSeeCall(Then, false);
    }
  );

  Scenario(
    'Without any storage a free user is still limited to one rival',
    ({ Given, And, When, Then }) => {
      givenNoStorage(Given);
      andOpened501(And);
      whenOpened(When, 502, 15);
      canSeeCall(Then, false);
    }
  );

  Scenario('Without any storage a new gameweek frees the slot', ({ Given, And, When, Then }) => {
    givenNoStorage(Given);
    andOpened501(And);
    whenOpened(When, 502, 16);
    canSeeCall(Then, true);
  });

  Scenario(
    'Storage that reads but cannot be written still limits a free user to one rival',
    ({ Given, And, When, Then }) => {
      Given('a user on the free tier whose browser storage is full', () => {
        tier = 'free';
        storage = makeFullStorage();
      });
      andOpened501(And);
      whenOpened(When, 502, 15);
      canSeeCall(Then, false);
    }
  );

  Scenario(
    "Full storage holding last gameweek's slot still limits a free user to one rival",
    ({ Given, And, When, Then }) => {
      Given(
        'a user on the free tier whose full browser storage holds rival 400 for gameweek 14',
        () => {
          tier = 'free';
          storage = makeFullStorage({
            [`simplyfpl:rivalDossierTeaser:${USER}`]: JSON.stringify({
              gw: 14,
              season: currentSeasonStartYear(),
              entryId: 400,
            }),
          });
        }
      );
      andOpened501(And);
      whenOpened(When, 502, 15);
      canSeeCall(Then, false);
    }
  );

  Scenario(
    "Last season's slot for the same gameweek does not lock this season's first rival",
    ({ Given, When, Then }) => {
      Given(
        'a user on the free tier whose storage holds rival 400 for gameweek 15 of last season',
        () => {
          tier = 'free';
          storage = makeStorage();
          storage.setItem(
            `simplyfpl:rivalDossierTeaser:${USER}`,
            JSON.stringify({ gw: 15, season: currentSeasonStartYear() - 1, entryId: 400 })
          );
        }
      );
      whenOpened(When, 501, 15);
      canSeeCall(Then, true);
    }
  );

  Scenario(
    'A claim made while storage worked still limits the user once storage is blocked',
    ({ Given, And, When, Then }) => {
      givenFreeUnopened(Given);
      andOpened501(And);
      And('their browser then blocks storage', () => {
        storage = makeBlockedStorage();
      });
      whenOpened(When, 502, 15);
      canSeeCall(Then, false);
    }
  );
});
