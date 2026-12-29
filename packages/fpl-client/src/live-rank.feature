Feature: Live points calculation

  Scenario: Captain scores double in a standard squad
    Given an 11-player squad where each player scores 5 points and the captain scores 10
    When I calculate live points
    Then the total should be 70

  Scenario: Triple Captain chip triples the captain score
    Given an 11-player squad with the Triple Captain chip and a captain scoring 10
    When I calculate live points
    Then the total should be 80

  Scenario: Triple Captain multiplier is read from pick.multiplier not the chip flag
    Given an 11-player squad with no active chip where the captain pick carries multiplier 3
    When I calculate live points
    Then the captain's points are tripled and the total is 80

  Scenario: Transfer hit is deducted from live points
    Given an 11-player squad scoring 50 gross points with a 4-point transfer hit
    When I calculate live points
    Then the net total should be 46

  Scenario: Bench Boost chip counts all 15 players
    Given 15 players each scoring 5 points with Bench Boost chip active
    When I calculate live points
    Then the total should be 75

  Scenario: Build live league table sorts by points descending
    Given three managers with live points of 60, 40, and 50
    When I build the live league table
    Then the managers should be ranked first, third, and second

  Scenario: Managers level on live points share a rank
    Given two managers level on 5 live points and a third on 1
    When I build the live league table
    Then the live ranks are 1, 1 and 3
    And movement is measured against the shared rank

  Scenario: Get current gameweek from bootstrap data
    Given bootstrap data with gameweek 1 marked as current
    When I get the current gameweek
    Then it should return 1

  Scenario: Get next gameweek from bootstrap data
    Given bootstrap data with gameweek 2 marked as next
    When I get the next gameweek
    Then it should return 2

  Scenario: Get the next gameweek deadline from bootstrap data
    Given bootstrap data with gameweek 2 as next and deadline "2025-08-22T17:30:00Z"
    When I get the next deadline
    Then it should return event 2 with deadline "2025-08-22T17:30:00Z"

  Scenario: No next deadline at the end of the season
    Given bootstrap data with no next gameweek
    When I get the next deadline
    Then it should return nothing

  Scenario: Format days and hours remaining
    Given 2 days 4 hours and 30 minutes remain
    When I format the time remaining
    Then it should read "2d 4h"

  Scenario: Format hours and minutes remaining
    Given 4 hours 32 minutes and 10 seconds remain
    When I format the time remaining
    Then it should read "4h 32m"

  Scenario: Format minutes and seconds remaining
    Given 12 minutes and 30 seconds remain
    When I format the time remaining
    Then it should read "12m 30s"

  Scenario: A passed deadline reads as closed
    Given the deadline has already passed
    When I format the time remaining
    Then it should read "closed"

  Scenario: A captain's revised bonus and the final feed are not counted twice
    Given a captain with 8 live points and a 4-point transfer hit
    When provisional bonus is corrected from 3 to 1
    And the official score then includes that 1 bonus point
    Then the net totals are 18 before correction, 14 after correction and 14 when settled
