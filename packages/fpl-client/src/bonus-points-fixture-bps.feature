Feature: Projected bonus from the bps of one fixture

  The live feed gives each player one bps figure for the whole gameweek. A
  fixture in play can carry its own bps for each player. When it does, a player
  with a second fixture is ranked only on what he earned in this one. A list
  that is empty or leaves a player out is not used.

  Scenario: A double gameweek projection ranks only the bps earned in the live fixture
    Given a player with 40 bps and 3 confirmed bonus from a finished fixture who has 2 bps in his live second fixture
    And two other players in the live fixture with 15 and 9 bps
    And the live fixture carries its own bps for each player
    When I predict bonus points for the gameweek
    Then the live fixture's bps leader gets 3 predicted bonus
    And the second player in the live fixture gets 2 predicted bonus
    And the player from the finished fixture gets only 1 predicted bonus for the live fixture

  Scenario: A list that leaves out a double gameweek player with minutes falls back to gameweek bps
    Given a player with 40 bps from a finished fixture who has minutes in his live second fixture
    And one other player in the live fixture with 15 bps
    And the live fixture lists bps for the other player only
    When I predict bonus points for the gameweek
    Then the projection ranks on gameweek bps as before

  Scenario: A player with one fixture is ranked on the live feed even when the fixture's list is behind
    Given a player with 40 bps and 3 confirmed bonus from a finished fixture who has 2 bps in his live second fixture
    And two other players in the live fixture with 15 and 9 bps
    And the live fixture's list still shows the first of them on 5 bps
    When I predict bonus points for the gameweek
    Then the live fixture's bps leader gets 3 predicted bonus
    And the second player in the live fixture gets 2 predicted bonus

  Scenario: A one-fixture player on 0 bps who is left out does not discard the list
    Given a player with 40 bps and 3 confirmed bonus from a finished fixture who has 2 bps in his live second fixture
    And two other players in the live fixture with 15 and 9 bps
    And a fourth player with minutes and 0 bps whom the list leaves out
    When I predict bonus points for the gameweek
    Then the live fixture's bps leader gets 3 predicted bonus
    And the player from the finished fixture gets only 1 predicted bonus for the live fixture

  Scenario: A fixture with an empty bps list falls back to gameweek bps
    Given an in-play fixture with bps values 30, 20, 10 whose own bps list is empty
    When I predict bonus points for the fixture
    Then the bonus points are 3, 2 and 1
