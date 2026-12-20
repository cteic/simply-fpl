Feature: Fixture planner grid

  Scenario: Grid returns the requested number of gameweeks
    Given a squad of 11 starters and fixtures for 5 gameweeks from GW1
    When I compute the planner grid starting at GW1 with count 5
    Then the grid should contain exactly 5 cells

  Scenario: Double gameweek cell is labelled correctly
    Given a starter who has two fixtures in GW1
    When I compute the planner grid starting at GW1 with count 1
    Then the GW1 cell should be marked as a double gameweek

  Scenario: Blank gameweek cell is labelled correctly
    Given a starter who has no fixture in GW1
    When I compute the planner grid starting at GW1 with count 1
    Then the GW1 cell should be marked as a blank

  Scenario: Live gameweek label includes the Live indicator
    Given bootstrap data marking GW2 as current and active
    When I compute the planner grid starting at GW2 with count 1
    Then the GW2 cell label should include Live

  Scenario: Bench players at positions 12-15 are excluded from the planner grid
    Given a squad of 15 players where positions 12-15 are bench players
    When I compute the planner grid starting at GW1 with count 1
    Then the grid cell should contain exactly 11 players

  Scenario: The dot shows availability and nothing else
    Given a fit starter who scored 12 points last gameweek
    And a starter rated 75% to play
    And a starter ruled out
    When I compute the planner grid starting at GW1 with count 1
    Then the fit starter should have no flag
    And the doubtful starter should be flagged as a doubt
    And the ruled out starter should be flagged as out

  Scenario: The grid stops at the last gameweek of the season
    Given a squad of 11 starters planning from GW37
    When I compute the planner grid starting at GW37 with count 5
    Then the grid should show only GW37 and GW38

  Scenario: The header span stops at GW38
    Given the planner starts at GW38
    When the gameweek span for 5 weeks is worked out
    Then the span runs from GW38 to GW38
