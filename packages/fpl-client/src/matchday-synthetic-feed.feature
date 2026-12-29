Feature: Synthetic matchday correction and stale feed cases

  Fictional managers and feeds for corrections that move a rank back, and
  for a live feed that pauses, repeats itself or arrives out of order.

  # Live-rank corrections

  Scenario: A reassigned goal swaps two managers and the reversal swaps them back
    Given two managers, one owning each of two forwards in the same match
    When a goal is credited to the first forward
    And the goal is reassigned to the second forward
    And the reassignment is reversed
    Then the first manager leads, then the second, then the first again
    And the final table is identical to the table before the reassignment

  Scenario: Points removed by a correction put the estimated rank back where it was
    Given a manager ranked 100000 who is level with the average on 50 points
    When a 6-point return is added and then removed
    Then the estimated rank improves and then returns to 100000

  # Stale, repeated and out-of-order feeds

  Scenario: A paused feed that repeats the same snapshot reports nothing
    Given a starter who has already scored
    When the same snapshot arrives again
    Then there are no events

  Scenario: A feed that resumes after a pause reports everything missed, once
    Given a starter on 2 points before the feed paused
    When the feed resumes with two goals and an assist for 15 points
    Then two goal events and one assist event are reported
    And the points gained across them add up to 13

  Scenario: An older snapshot arriving late does not create a second goal
    Given a goal by a starter that has already been reported
    When an older snapshot arrives and the newer one is then replayed
    Then the older snapshot produces no events
    And the replayed goal carries the same id as the first report
