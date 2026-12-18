Feature: Replay synthetic field
  The replay rebuilds the bundle's synthetic field so the live app's
  estimator can read a rank off it at any point in a gameweek.

  Scenario: A bundle without a recorded field falls back to the flat estimate
    Given a manifest with ranks but no field
    When the field is rebuilt for gameweek 2 at half time
    Then there is no field to estimate against

  Scenario: Gameweek 1 starts mid-table
    Given a manifest whose field after gameweek 1 has a spread of 14 points over 1000 entries
    When the field is rebuilt for gameweek 1 at kickoff
    Then the pre-gameweek rank is 500

  Scenario: A total below the field's mean still gets a rank inside the field
    Given a manifest whose field after gameweek 1 has a spread of 14 points over 1000 entries
    When the field is rebuilt for gameweek 1 at kickoff
    Then a manager 20 points behind the field ranks between 500 and 1000
