Feature: Synthetic season replay bundle

  The /replay route plays a season from the static bundle under
  public/replay/2025-26. The manager in that bundle is made up: no real
  FPL manager's name, team name, entry id or picks are published.

  Scenario: The manifest names the demo manager
    Given the committed replay bundle
    Then the manifest entry is "Demo FC" managed by "Demo Manager"
    And the manifest entry id and league id are both 0

  Scenario: No real manager identity appears anywhere in the bundle
    Given the committed replay bundle
    Then no bundle file mentions "90041461" or "Team 90041461"
    And every name field in the bundle belongs to the demo manager

  Scenario: The demo squad is not copied from an archived manager
    Given the committed replay bundle
    And the archived 2025-26 mini-league
    Then no gameweek's picks match any archived manager's picks for that gameweek
