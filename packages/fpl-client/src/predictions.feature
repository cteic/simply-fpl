Feature: Match-day prediction rounds
  A points-only game inside a mini-league. Each gameweek the league gets one
  round of five questions built from its own captaincy, ownership and table.
  Nobody writes the questions.

  The replay scenarios use the archived 2025-26 season for league 99000001.

  Scenario: The captain question uses the league's most-captained player
    Given the archived league at the gameweek 10 deadline
    When I build the prediction round
    Then the round has 5 questions and locks at "2025-11-01T13:30:00Z"
    And the captain question is about "Haaland"
    And it is captained by 49 of 62 managers
    And the captain line is 7.5 points

  Scenario: The top scorer question offers the top four of the league table
    Given the archived league at the gameweek 10 deadline
    When I build the prediction round
    Then the top scorer question offers entries "90097943, 90000718, 90041461, 90000995"

  Scenario: The head to head pairs the closest neighbours in the table
    Given the archived league at the gameweek 10 deadline
    When I build the prediction round
    Then the head to head is between entries "90000718, 90041461"

  Scenario: The differential is a player almost nobody in the league owns
    Given the archived league at the gameweek 10 deadline
    When I build the prediction round
    Then the differential question is about "Gibbs-White"
    And 1 of 62 managers own that player

  Scenario: The clean sheet question uses the defence the league owns most
    Given the archived league at the gameweek 10 deadline
    When I build the prediction round
    Then the clean sheet question is about "Arsenal", away in fixture 92

  Scenario: The same inputs always give the same round
    Given the archived league at the gameweek 10 deadline
    When I build the prediction round
    And I build it again with every input list in reverse order
    Then both rounds are identical

  Scenario: A different league gets a different round
    Given the archived league at the gameweek 10 deadline
    When I build the prediction round
    And I build a round for only the 10 lowest entry ids in that league
    Then the smaller round counts captaincy and ownership out of 10 managers
    And the two rounds differ

  Scenario: A league of one manager has no manager questions
    Given a league of 1 managers at the gameweek 5 deadline
    When I build the prediction round
    Then the round has only the templates "captain_over_under, clean_sheet"
