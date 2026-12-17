Feature: Differentials target when rival picks fail to load

  The Rivals differentials card compares your picks with the nearest rival
  above you. A rival whose picks request fails must never leave the card
  loading forever: the card compares against a rival that did load, or
  reports the failure.

  Scenario: The only rival above you fails to load
    Given I am entry 100 at rank 2
    And rival entry 200 "Bob Rival" is at rank 1
    And the API returns 404 for the picks of entry 200
    When the rival picks are fetched and the differentials target is selected
    Then the differentials target is "failed"
    And the failed rivals are "Bob Rival"

  Scenario: The nearest rival fails and a rival further above loads
    Given I am entry 100 at rank 3
    And rival entry 200 "Bob Rival" is at rank 2
    And rival entry 300 "Cat Rival" is at rank 1
    And the API returns 404 for the picks of entry 200
    When the rival picks are fetched and the differentials target is selected
    Then the differentials target is "compare"
    And the differentials compare against "Cat Rival"
    And the failed rivals are "Bob Rival"

  Scenario: Every rival above you loads
    Given I am entry 100 at rank 2
    And rival entry 200 "Bob Rival" is at rank 1
    When the rival picks are fetched and the differentials target is selected
    Then the differentials target is "compare"
    And the differentials compare against "Bob Rival"
    And no rivals failed to load

  Scenario: Rival picks still in flight keep the card loading
    Given I am entry 100 at rank 2
    And rival entry 200 "Bob Rival" is at rank 1
    When the differentials target is selected before the rival picks arrive
    Then the differentials target is "loading"

  Scenario: The nearest rival is still loading and a rival further above has loaded
    Given I am entry 100 at rank 3
    And rival entry 200 "Bob Rival" is at rank 2
    And rival entry 300 "Cat Rival" is at rank 1
    When the differentials target is selected with only the picks of entry 300 loaded
    Then the differentials target is "compare"
    And the differentials compare against "Cat Rival"

  Scenario: The nearest rival fails and a rival further above is still loading
    Given I am entry 100 at rank 3
    And rival entry 200 "Bob Rival" is at rank 2
    And rival entry 300 "Cat Rival" is at rank 1
    When the differentials target is selected with the picks of entry 200 failed and entry 300 pending
    Then the differentials target is "loading"

  Scenario: My own picks fail to load
    Given I am entry 100 at rank 2
    And rival entry 200 "Bob Rival" is at rank 1
    And the API returns 404 for the picks of entry 100
    And the API returns 404 for the picks of entry 200
    When the rival picks are fetched and the differentials target is selected
    Then the differentials target is "failed"
    And the failure includes my own picks
