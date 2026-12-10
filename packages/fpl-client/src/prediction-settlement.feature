Feature: Settling match-day predictions
  Code settles every question in a round from live data, and says which answer
  was correct. One point per correct answer. Nobody marks anything.

  The replay scenarios use the archived 2025-26 season for league 99000001.
  Outcomes are listed in template order: captain over or under, league top
  scorer, head to head, differential, clean sheet.

  Scenario: A replayed gameweek settles every template
    Given the archived league at the gameweek 10 deadline
    And the prediction round is built
    When I settle the round with the archived results
    Then the outcomes are "over | 90000995 | 90041461 | yes | yes"
    And the settlement is complete

  Scenario: A second replayed gameweek settles the other way
    Given the archived league at the gameweek 20 deadline
    And the prediction round is built
    When I settle the round with the archived results
    Then the outcomes are "under | 90041461 | 90001961 | yes | no"
    And the settlement is complete

  Scenario: A postponed fixture voids the questions that depend on it
    Given the archived league at the gameweek 10 deadline
    And the prediction round is built
    And fixture 96 is dropped from the gameweek
    When I settle the round with the archived results
    Then the outcomes are "void fixture_postponed | 90000995 | 90041461 | yes | yes"
    And the settlement is complete
    And a player who gave every correct answer scores 4

  Scenario: A fixture moved to a later gameweek voids its question
    Given the archived league at the gameweek 10 deadline
    And the prediction round is built
    And fixture 92 is moved to gameweek 12
    When I settle the round with the archived results
    Then the outcomes are "over | 90000995 | 90041461 | yes | void fixture_postponed"

  Scenario: Managers level on points are both correct
    Given a league of 3 managers at the gameweek 5 deadline
    And the prediction round is built
    And entries "12, 13" both score 50 in the gameweek
    When I settle the round
    Then the outcomes are "over | 11 | 12+13 | yes | yes"

  Scenario: A midfielder's clean sheet is not a return
    Given a league of 3 managers at the gameweek 5 deadline
    And the prediction round is built
    And the differential player keeps a clean sheet without a goal or an assist
    When I settle the round
    Then the outcomes are "over | 11 | 13 | no | yes"

  Scenario: A question waits while its fixture is not final
    Given a league of 3 managers at the gameweek 5 deadline
    And the prediction round is built
    And fixture 501 has not finished
    When I settle the round
    Then the outcomes are "pending | pending | pending | yes | pending"
    And the settlement is not complete

  Scenario: A fixture added after the round was built keeps its player waiting
    Given a league of 3 managers at the gameweek 5 deadline
    And the prediction round is built
    And unfinished fixture 503 joins the gameweek for teams "3, 1"
    When I settle the round
    Then the outcomes are "over | pending | pending | pending | yes"
    And the settlement is not complete

  Scenario: A manager who left the league voids their question
    Given a league of 3 managers at the gameweek 5 deadline
    And the prediction round is built
    And entry 13 has left the league
    When I settle the round
    Then the outcomes are "over | void missing_data | void missing_data | yes | yes"

  Scenario: Each correct answer scores one point
    Given a league of 3 managers at the gameweek 5 deadline
    And the prediction round is built
    When I settle the round
    And a player answers "over | 12 | 13 | no | yes"
    Then the player scores 3

  Scenario: A streak counts consecutive gameweeks with three or more correct
    Given weekly scores of "2, 3, 5, 4"
    Then the streak is 3

  Scenario: A poor latest gameweek ends the streak
    Given weekly scores of "4, 5, 1"
    Then the streak is 0
