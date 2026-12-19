Feature: Replay rank consistency
  The replay plays a synthetic manager's season one gameweek at a time. Its
  live rank must agree with the ranks the bundle settled, and the headline
  rank must agree with the post-subs rank shown under it.

  Scenario: Each gameweek finishes on the rank the bundle settled
    Given the committed replay bundle
    When each gameweek is replayed to full time
    Then the post-subs points match the gameweek's settled points
    And the post-subs rank matches the gameweek's settled overall rank

  Scenario: Each gameweek starts on the rank the last one settled
    Given the committed replay bundle
    When each gameweek from 2 is replayed at kickoff
    Then the headline rank and the post-subs rank both equal the previous settled rank

  Scenario: The headline and post-subs ranks agree all through a gameweek
    Given the committed replay bundle
    When each gameweek is replayed at a quarter, half, three quarters and full time
    Then the two ranks are equal whenever no substitution changes the points
    And the post-subs rank is never worse when the substitutes add points

  Scenario: What if? prices a change with the replay's own estimator
    Given the committed replay bundle
    When each gameweek is replayed at half time
    Then pricing the post-subs points gives the post-subs rank
    And the price comes from the rank curve, not the flat model
