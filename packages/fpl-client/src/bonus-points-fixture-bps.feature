Feature: Projected bonus from the bps of one fixture

  The live feed gives each player one bps figure for the whole gameweek. A
  fixture can carry its own bps for each player. When it does, the projection
  for that fixture ranks only what was earned in it.

  Scenario: A double gameweek projection ranks only the bps earned in the live fixture
    Given a player with 40 bps and 3 confirmed bonus from a finished fixture who has 2 bps in his live second fixture
    And two other players in the live fixture with 15 and 9 bps
    And the live fixture carries its own bps for each player
    When I predict bonus points for the gameweek
    Then the live fixture's bps leader gets 3 predicted bonus
    And the second player in the live fixture gets 2 predicted bonus
    And the player from the finished fixture gets only 1 predicted bonus for the live fixture

  Scenario: A player the live fixture does not list earns no projected bonus in it
    Given a player with 40 bps from a finished fixture and none yet in his live second fixture
    And one other player in the live fixture with 15 bps
    And the live fixture lists bps for the other player only
    When I predict bonus points for the gameweek
    Then the listed player gets 3 predicted bonus
    And the unlisted player keeps only his confirmed bonus

  Scenario: A fixture with an empty bps list falls back to gameweek bps
    Given an in-play fixture with bps values 30, 20, 10 whose own bps list is empty
    When I predict bonus points for the fixture
    Then the bonus points are 3, 2 and 1
