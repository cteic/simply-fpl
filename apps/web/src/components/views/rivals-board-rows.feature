Feature: Rivals board keeps every rival listed

  The Rivals card lists the user and the rivals around them in the league.
  Once live data arrives, rivals with loaded picks are ordered by live points.
  A rival whose picks have not loaded, or failed to load, keeps its row with
  its standings (rank, manager, team) and shows no live figures.

  Scenario: Live data arrives with only my picks loaded
    Given a league where I am 3rd and two rivals are 2nd and 4th
    And only my picks have loaded
    When the board is ordered with live data
    Then the board lists 3 rows
    And my row comes first, then the rivals in standings order

  Scenario: Rivals with live points come first, ordered by points
    Given a league where I am 3rd and two rivals are 2nd and 4th
    And my picks and the 4th-placed rival's picks have loaded
    And the 4th-placed rival has more live points than me
    When the board is ordered with live data
    Then the rows are the 4th-placed rival, me, then the 2nd-placed rival

  Scenario: A rival whose picks failed says so
    Given a rival row whose picks failed to load
    When the rival row renders
    Then it shows "Picks unavailable"
    And it shows no live points

  Scenario: A rival whose picks are still loading shows no figures
    Given a rival row whose picks are still loading
    When the rival row renders
    Then it shows no live points
    And it does not show "Picks unavailable"
