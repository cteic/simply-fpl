Feature: What-If Simulator

  Scenario: What-if panel opens when clicking the captain tile What if? button
    Given a saved test manager has Salah as captain and Haaland in the XI
    When I visit the home page
    And I click the What if? button on the captain tile
    Then the what-if panel is visible showing captain alternatives

  Scenario: Opening the what-if panel brings it into view
    Given a saved test manager has Salah as captain and Haaland in the XI
    When I visit the home page
    And I click the What if? button on the captain tile
    Then the what-if panel is scrolled into view

  Scenario: Simulating a captain swap shows updated points and rank delta
    Given a saved test manager has Salah as captain and Haaland in the XI
    When I visit the home page
    And I click the What if? button on the captain tile
    And I select Haaland from the what-if panel
    Then the what-if panel shows eight extra points and a rank gain

  Scenario: Resetting the simulation restores the original state
    Given a saved test manager has Salah as captain and Haaland in the XI
    When I visit the home page
    And I click the What if? button on the captain tile
    And I select Haaland from the what-if panel
    And I click Reset in the what-if panel
    Then the what-if panel shows no simulation result
