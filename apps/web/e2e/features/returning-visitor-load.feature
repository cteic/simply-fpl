Feature: A returning visitor's dashboard starts loading at once

  A saved team means the visitor never sees the landing page. The home route
  must start the dashboard's data requests from the page head and must not
  download the landing photographs behind the hidden hero.

  Background:
    Given the Worker returns deterministic FPL fixtures
    And the page's image requests are recorded

  Scenario: A saved team starts its data requests and skips the landing photographs
    Given a team id is saved in storage
    When I visit the home page on a phone in portrait
    Then the page head starts the dashboard data requests
    And the loading shell replaced the landing hero in the server HTML
    And no landing photograph was requested

  Scenario: A saved team sees the loading shell before any JavaScript runs
    Given a team id is saved in storage
    And the app's JavaScript never arrives
    When I open the home page without waiting for it to settle
    Then the loading shell is on screen and the landing hero is not

  Scenario: A first-time visitor sees the landing hero before any JavaScript runs
    Given the app's JavaScript never arrives
    When I open the home page without waiting for it to settle
    Then the landing hero is on screen and the loading shell is not

  Scenario: A first-time visitor still gets the hero photograph early
    When I visit the home page on a phone in portrait
    Then the page head preloads only the hero photograph
    And the hero photograph was requested
