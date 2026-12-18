Feature: Number ticker easing
  The ticker eases a number to its new value. A value that keeps changing,
  like a replayed live rank, must still reach the figure it is aiming at.

  Scenario: A new target starts from the number on screen
    Given the ticker is easing from 1000000 to 2000000
    When the target changes to 2100000 after 350ms
    Then the new tween starts from the value shown at 350ms
    And the value shown does not jump backwards

  Scenario: A target that changes faster than the duration still converges
    Given the ticker shows 1000000
    When the target climbs by 10000 every 100ms for 3 seconds
    Then the value shown ends within 2% of the final target
