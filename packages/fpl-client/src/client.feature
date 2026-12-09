Feature: FPL proxy client

  Scenario: Fetch bootstrap static data via Worker proxy
    Given the Worker proxy is returning bootstrap static data
    When I call getBootstrapStatic
    Then I receive a response containing events and elements

  Scenario: Fetch live gameweek data via Worker proxy
    Given the Worker proxy is returning live gameweek data for event 1
    When I call getLiveGameweek for event 1
    Then I receive live element scores

  Scenario: Fetch manager entry via Worker proxy
    Given the Worker proxy is returning entry data for manager 12345
    When I call getEntry for manager 12345
    Then I receive the manager name and overall rank

  Scenario: Fetch a manager's season history via Worker proxy
    Given the Worker proxy is returning season history for manager 12345
    When I call getEntryHistory for manager 12345
    Then I receive one row per gameweek played
    And I receive the chips the manager has played

  Scenario: Fetch a manager's transfers via Worker proxy
    Given the Worker proxy is returning transfers for manager 12345
    When I call getEntryTransfers for manager 12345
    Then I receive each transfer with the players in and out and its time

  Scenario: A manager with no transfers returns an empty list
    Given the Worker proxy is returning no transfers for manager 12345
    When I call getEntryTransfers for manager 12345
    Then I receive an empty list of transfers

  Scenario: A malformed transfers response is rejected
    Given the Worker proxy returns transfers with a missing player id
    When I call getEntryTransfers and it fails
    Then an error naming the unexpected response shape is thrown

  Scenario: A malformed history response is rejected
    Given the Worker proxy returns a history payload with no gameweek rows
    When I call getEntryHistory and it fails
    Then an error naming the unexpected response shape is thrown

  Scenario: A history row with no bench points is rejected
    Given the Worker proxy returns a history row with no bench points
    When I call getEntryHistory and it fails
    Then an error naming the unexpected response shape is thrown

  Scenario: Fetch a rival's profile via the Worker
    Given the Worker is returning a rival profile for manager 777
    When I call getRivalProfile for manager 777 as viewer 12345
    Then I receive the rival's profile and predicted captain
    And the request named viewer 12345

  Scenario: A malformed rival profile response is rejected
    Given the Worker returns a rival profile with no captain call
    When I call getRivalProfile and it fails
    Then an error naming the unexpected response shape is thrown

  Scenario: A rival profile with a malformed list item is rejected
    Given the Worker returns rival profiles that each hold one malformed list item
    When I call getRivalProfile for each of them
    Then every call throws an error naming the unexpected response shape

  Scenario: A rival profile with empty lists is accepted
    Given the Worker returns a rival profile whose lists are all empty
    When I call getRivalProfile for manager 777
    Then I receive a profile with no favourite captains

  Scenario: Failed request throws a descriptive error
    Given the Worker proxy returns a 500 error
    When I call getBootstrapStatic and it fails
    Then an error containing the status code is thrown
