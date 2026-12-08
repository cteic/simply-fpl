Feature: Live rank estimation

  Scenario: Live rank estimate moves up when scoring above average
    Given my pre-gameweek rank is 100000 and the average score is 30
    When I score 50 live points
    Then the live rank estimate is 86000 with movement up 14000

  Scenario: Live rank estimate moves down when scoring below average
    Given my pre-gameweek rank is 100000 and the average score is 50
    When I score 30 live points
    Then the live rank estimate is 114000 with movement down 14000

  Scenario: Live rank estimate clamps to 1 at the top
    Given my pre-gameweek rank is 500 and the average score is 30
    When I score 100 live points
    Then the live rank estimate is 1 with movement up 49000

  Scenario: Rank details derive pre-subs and post-subs ranks with change percent
    Given my pre-gameweek rank is 100000 and the average score is 30
    When I compute rank details with 50 live points and 58 post-subs points
    Then the old rank is 100000, pre-subs rank 86000, post-subs rank 80400 and change 19.6 percent

  Scenario: Rank details are unavailable without a pre-gameweek rank
    Given my pre-gameweek rank is 0 and the average score is 30
    When I compute rank details with 50 live points and 58 post-subs points
    Then there are no rank details

  Scenario: Season-mismatch bootstrap triggers live-cohort aggregate over captured distribution
    Given a captured GW1 distribution from season 2025
    And a live cohort score distribution with mean 60 for season 2026
    And a bootstrap showing GW1 deadline in August 2026
    When I call estimateLiveRankSmart with gw 1 and the live aggregate
    Then the estimate source is "live-cohort"

  Scenario: Same-season bootstrap uses the captured distribution
    Given a captured GW1 distribution from season 2025
    And a bootstrap showing GW1 deadline in August 2025
    When I call estimateLiveRankSmart with gw 1 and no live aggregate
    Then the estimate source is "captured-same-season"

  Scenario: Season-mismatch without live aggregate falls to prior-season-scaled
    Given a captured GW1 distribution from season 2025
    And a bootstrap showing GW1 deadline in August 2026
    When I call estimateLiveRankSmart with gw 1 and no live aggregate
    Then the estimate source is "captured-prior-season-scaled"

  Scenario: No captured distribution and no live aggregate falls to flat heuristic
    Given no captured distribution exists for gw 999
    When I call estimateLiveRankSmart for gw 999 with no live aggregate
    Then the estimate source is "flat-heuristic"

  Scenario: The rank denominator comes from the gameweek's own ranked_count
    Given a bootstrap whose current gameweek reports 11261396 ranked entries
    When I read the ranked entry count
    Then it is 11261396 rather than the hardcoded approximation

  Scenario: The rank denominator falls back when FPL omits ranked_count
    Given a bootstrap whose events carry no ranked_count
    When I read the ranked entry count
    Then it is the hardcoded approximation
