Feature: Differentials panel when rival picks fail to load

  The rivals board compares your picks with the nearest rival above you.
  A rival whose picks request fails must never leave the panel loading
  forever: the panel compares against a rival that did load, or names
  the failure.

  Background:
    Given I am entry 100 at rank 3
    And rival entry 200 "Bob Rival" is at rank 2
    And rival entry 300 "Cat Rival" is at rank 1

  Scenario: Every rival above me loads
    Given my picks have loaded
    And the picks of entry 200 have loaded
    And the picks of entry 300 have loaded
    When the differentials panel state is selected
    Then the panel compares against "Bob Rival"
    And the panel shows no notice

  Scenario: The nearest rival fails and a rival further above loads
    Given my picks have loaded
    And the picks of entry 200 failed
    And the picks of entry 300 have loaded
    When the differentials panel state is selected
    Then the panel compares against "Cat Rival"
    And the panel notice reads "Couldn't load picks for Bob Rival."

  Scenario: The nearest rival is pending and a rival further above loads
    Given my picks have loaded
    And the picks of entry 300 have loaded
    When the differentials panel state is selected
    Then the panel compares against "Cat Rival"
    And the panel shows no notice

  Scenario: Every rival above me fails
    Given my picks have loaded
    And the picks of entry 200 failed
    And the picks of entry 300 failed
    When the differentials panel state is selected
    Then the panel shows the error "Couldn't load picks for Cat Rival, Bob Rival."

  Scenario: The nearest rival fails and a rival further above is still pending
    Given my picks have loaded
    And the picks of entry 200 failed
    When the differentials panel state is selected
    Then the panel shows the status "Loading rival picks…"

  Scenario: My own picks fail to load
    Given my picks failed
    And the picks of entry 200 have loaded
    And the picks of entry 300 have loaded
    When the differentials panel state is selected
    Then the panel shows the error "Couldn't load picks right now. Try again in a moment."

  Scenario: The panel follows the selected language
    Given the selected language is German
    And my picks failed
    When the differentials panel state is selected
    Then the panel shows the error in German
