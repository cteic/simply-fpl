Feature: Rival profile endpoint

  /rival-profile/{entryId} profiles a rival from their season so far and
  predicts their next captain (RFC 008). Picks for a finished gameweek never
  change, so they are fetched once and kept with no expiry, one key each.

  Background:
    Given a season where GW1 to GW3 are settled, GW4 is in progress and GW5 is next
    And rival 77 has captained Haaland in every gameweek played

  Scenario: The first request builds the profile and the captain call
    When I request the rival profile for entry 77
    Then the response is a profile for entry 77 covering 4 gameweeks
    And the predicted captain for GW5 is Haaland
    And the response is a cache miss

  Scenario: Settled gameweek picks are kept with no expiry
    When I request the rival profile for entry 77
    Then the picks for GW1 to GW3 are stored with no expiry
    And the picks for GW4 are stored for 60 seconds

  Scenario: Shared FPL keys are stored with their expiry recorded
    When I request the rival profile for entry 77
    Then bootstrap-static is stored for 1 hour with its expiry recorded
    And the picks for GW4 are stored with no expiry record

  Scenario: A second request does not fetch settled picks again
    Given the rival profile for entry 77 has been requested once
    When I request the rival profile for entry 77
    Then no settled gameweek picks were fetched from FPL
    And the response is a cache hit

  Scenario: A gameweek that failed to load is fetched again next time
    Given FPL fails the GW2 picks call once
    And the rival profile for entry 77 has been requested once
    When I request the rival profile for entry 77
    Then only the GW2 picks were fetched from FPL
    And the picks for GW1 to GW3 are stored with no expiry

  Scenario: An injured player is not the predicted captain
    Given Haaland is flagged as injured in the full bootstrap
    When I request the rival profile for entry 77
    Then the predicted captain for GW5 is Salah
    And Haaland is listed as a flagged starter

  Scenario: A player with no fixture next gameweek is not the predicted captain
    Given Haaland's club has no fixture in GW5
    When I request the rival profile for entry 77
    Then the predicted captain for GW5 is Salah

  Scenario: The viewer's entry supplies the hits-when-behind figure
    Given viewer 88 has led rival 77 since GW1
    When I request the rival profile for entry 77 as viewer 88
    Then the hits-when-behind rate is 0

  Scenario: Without a viewer the hits-when-behind figure is unknown
    When I request the rival profile for entry 77
    Then the hits-when-behind rate is unknown

  Scenario: An unknown entry is not found
    When I request the rival profile for entry 404
    Then the response status is 404

  Scenario: An FPL outage on a rival's history is not reported as a missing entry
    Given FPL fails the history call for entry 77
    When I request the rival profile for entry 77
    Then the response status is 502

  Scenario: A malformed history body is reported as a bad gateway
    Given FPL returns a malformed history for entry 77
    When I request the rival profile for entry 77
    Then the response status is 502

  Scenario: A request that read stale storage does not erase gameweeks stored meanwhile
    Given FPL fails the GW3 picks call once
    And the rival profile for entry 77 has been requested once
    And storage returns stale reads of settled picks
    When I request the rival profile for entry 77
    Then the picks for GW1 to GW3 are stored with no expiry

  Scenario: A malformed bootstrap item is reported as a bad gateway
    Given FPL returns a bootstrap with a null event
    When I request the rival profile for entry 77
    Then the response status is 502

  Scenario: A player missing its chance of playing is reported as a bad gateway
    Given FPL returns a bootstrap with a player that has no chance of playing
    When I request the rival profile for entry 77
    Then the response status is 502

  Scenario: A bootstrap failure is reported as a bad gateway
    Given FPL fails the bootstrap call
    When I request the rival profile for entry 77
    Then the response status is 502
