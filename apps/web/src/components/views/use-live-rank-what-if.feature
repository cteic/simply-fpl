Feature: What if? on the live-rank page
  What if? prices a change with the same estimator and the same bonus as the
  live-rank figure, so its rank change agrees with the rank on screen.

  Scenario: A captain change is priced with the live estimator and the live bonus
    Given a live squad whose captain has 2 points
    And a starter with 10 points and 3 provisional bonus
    And a live-rank estimator worth 100 places a point
    When What if? moves the armband to that starter
    Then the simulated score counts the provisional bonus
    And the rank change comes from the live-rank estimator, not 700 places a point
