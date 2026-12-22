Feature: Touchline matchday presentation

  Scenario: The saved team moves above a rival
    Given my team is second with 1096 points
    When I view the Touchline table
    Then the leading rival is 3 points ahead and the trailing rival is 2 behind
    And the comparison opens against the manager directly above me

  Scenario: The current team is absent from the returned standings
    Given a page of standings without my team
    When I view the Touchline table
    Then no gaps or nearby comparison are invented
