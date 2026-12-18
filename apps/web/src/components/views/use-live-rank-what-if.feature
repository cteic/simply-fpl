Feature: What if? on the live-rank page
  What if? prices a change with the same estimator and the same bonus as the
  live-rank figure, so its rank change agrees with the rank on screen.

  Scenario: The simulation gets the live estimator and the live bonus
    Given a live-rank page with a curve-backed estimator and provisional bonus
    When the What if? simulation input is built
    Then it carries the live-rank estimator
    And it carries the provisional bonus the live points count
