Feature: Touchline match notes and league standings
  Scenario: You move above a rival
    Given the manager has moved from third to second
    When the Touchline table presents the standings
    Then the highlighted manager is up one with a zero gap
    And rivals have signed gaps relative to the manager

  Scenario: The manager is off the current page
    Given the manager is missing from the current standings page
    When the Touchline table presents the standings
    Then no personal gaps or highlighted rows are invented

  Scenario: An active captain scores
    Given the captain's goal updates the score
    Then Frank celebrates the actual change in points

  Scenario: A goal on the bench
    Given a substitute scores while three bonus points are pending
    Then Frank mentions the provisional bonus instead of celebrating a bench goal
