Feature: Touchline matchday

  Scenario: Switching from the pitch to a list preserves the score and captain
    Given the "touchline" theme is stored
    And a saved test manager has Salah as captain and Haaland in the XI
    When I visit the home page
    Then the Touchline team is visible
    And the Touchline captain and score reflect the saved XI
    When I switch the Touchline team to the list
    Then I see the same squad in the Touchline list
    And the Touchline captain and score reflect the saved XI

  Scenario: Opening the captain shortcut from another page and tapping it again resets the simulation
    Given the "touchline" theme is stored
    And a saved test manager has Salah as captain and Haaland in the XI
    When I visit the home page on a phone in portrait
    Then the Touchline team is visible
    And the gameweek score and captain are in the first screen
    When I visit the leagues page
    And I click Decline on the consent banner
    And I tap the Touchline captain shortcut
    Then the what-if panel is visible showing captain alternatives
    When I select Haaland from the what-if panel
    Then the what-if panel shows eight extra points and a rank gain
    When I tap the Touchline captain shortcut
    Then the what-if panel shows no simulation result
    And the Touchline captain and score reflect the saved XI

  Scenario: A manager can compare against the team above from a mini-league
    Given the "touchline" theme is stored
    And the Worker returns deterministic FPL fixtures
    And a team id is saved in storage
    When I visit the leagues page
    Then I see the Touchline league gap to Mike United
    When I choose the Touchline head-to-head tab
    Then the table compares just my team and Mike United
