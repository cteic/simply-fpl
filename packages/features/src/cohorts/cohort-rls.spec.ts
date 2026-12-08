import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { canReadCohortTier, type UserTier } from './cohort-rls';
import type { CohortTier } from './types';

const feature = await loadFeature('./cohort-rls.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('Free user may read top_10k cohort rows', ({ Given, When, Then }) => {
    let userTier: UserTier;
    let cohortTier: CohortTier;
    let canRead: boolean;

    Given("a signed-in user with tier 'free'", () => {
      userTier = 'free';
    });

    When("they request cohort data for tier 'top_10k'", () => {
      cohortTier = 'top_10k';
      canRead = canReadCohortTier(userTier, cohortTier);
    });

    Then('access is granted', () => {
      expect(canRead).toBe(true);
    });
  });

  Scenario("Free user is denied 'overall' cohort rows", ({ Given, When, Then }) => {
    let userTier: UserTier;
    let cohortTier: CohortTier;
    let canRead: boolean;

    Given("a signed-in user with tier 'free'", () => {
      userTier = 'free';
    });

    When("they request cohort data for tier 'overall'", () => {
      cohortTier = 'overall';
      canRead = canReadCohortTier(userTier, cohortTier);
    });

    Then('access is denied', () => {
      expect(canRead).toBe(false);
    });
  });

  Scenario("Pro user may read 'overall' cohort rows", ({ Given, When, Then }) => {
    let userTier: UserTier;
    let cohortTier: CohortTier;
    let canRead: boolean;

    Given("a signed-in user with tier 'pro'", () => {
      userTier = 'pro';
    });

    When("they request cohort data for tier 'overall'", () => {
      cohortTier = 'overall';
      canRead = canReadCohortTier(userTier, cohortTier);
    });

    Then('access is granted', () => {
      expect(canRead).toBe(true);
    });
  });

  Scenario("Ultimate user may read 'legendary' cohort rows", ({ Given, When, Then }) => {
    let userTier: UserTier;
    let cohortTier: CohortTier;
    let canRead: boolean;

    Given("a signed-in user with tier 'ultimate'", () => {
      userTier = 'ultimate';
    });

    When("they request cohort data for tier 'legendary'", () => {
      cohortTier = 'legendary';
      canRead = canReadCohortTier(userTier, cohortTier);
    });

    Then('access is granted', () => {
      expect(canRead).toBe(true);
    });
  });
});
