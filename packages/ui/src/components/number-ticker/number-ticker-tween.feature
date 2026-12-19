Feature: Number ticker easing
  The ticker eases a number to its new value. Figures beside it jump straight
  to each new value, so the ticker must show the same number whenever updates
  come faster than its easing, as in a replay at 16x.

  Scenario: A settled ticker eases from the number on screen
    Given the ticker shows 1000000 and has settled
    When the target changes to 2000000
    Then the new tween starts from 1000000
    And it reaches 2000000 once the duration has passed

  Scenario: A new target that arrives mid-tween shows at once
    Given the ticker is easing from 1000000 to 2000000
    When the target changes to 2100000 after 150ms
    Then the ticker shows 2100000 straight away

  Scenario: A target that changes faster than the duration always matches it
    Given the ticker shows 1000000 and has settled
    When the target climbs by 10000 every 100ms for 3 seconds
    Then the ticker shows each new target as soon as it arrives

  Scenario: Reduced motion shows every change at once
    Given the ticker shows 1000000 and has settled
    When the target changes to 2000000 with reduced motion on
    Then the ticker shows 2000000 straight away
