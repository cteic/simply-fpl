Feature: Live socket parameter and caller checks

  The /live/ws route opens a live socket on a LiveGwDO, one per gameweek. Only
  season gameweeks 1 to 38 are valid. The capture tick and recording replay are
  internal: the caller must send the internal secret header, and anyone without
  it is refused before a DO starts polling.

  Scenario: A gameweek outside the season is refused
    When a client opens a live socket with each gw of "0", "39", "01", "1e1" and "abc"
    Then every response status is 400
    And no live DO is addressed

  Scenario: The normal WebSocket path reaches the gameweek DO
    When a client opens a live socket with gw "12"
    Then the request is forwarded to the DO named "gw:12"

  Scenario: A WebSocket upgrade to the DO still starts the live poll
    Given a live DO with the internal secret configured
    When the DO receives a WebSocket upgrade for gw "12" from "https://simplyfpl.com"
    Then the socket is accepted
    And the DO has an alarm and stored gameweek 12

  Scenario: A request without a WebSocket upgrade is refused before the DO
    When a client sends a plain GET to the live socket with gw "12"
    Then the response status is 426
    And no live DO is addressed

  Scenario: A capture tick through the public route without the secret is refused
    When a client requests a capture tick for gw "38" without the secret
    Then the response status is 403
    And no live DO is addressed

  Scenario: A capture tick sent straight to the DO without the secret starts no poll
    Given a live DO with the internal secret configured
    When the DO receives a capture tick for gw "38" without the secret
    Then the response status is 403
    And the DO has no alarm and no stored gameweek

  Scenario: A capture tick with the wrong secret starts no poll
    Given a live DO with the internal secret configured
    When the DO receives a capture tick for gw "38" with secret "wrong-value"
    Then the response status is 403
    And the DO has no alarm and no stored gameweek

  Scenario: A capture tick is refused when no secret is configured
    Given a live DO without the internal secret configured
    When the DO receives a capture tick for gw "38" with secret "anything"
    Then the response status is 403
    And the DO has no alarm and no stored gameweek

  Scenario: The scheduled capture tick with the secret starts the poll
    Given a live DO with the internal secret configured
    When the DO receives a capture tick for gw "38" with the configured secret
    Then the response status is 200
    And the DO has an alarm and stored gameweek 38

  Scenario: The scheduled handler sends the internal secret
    When the gw38 capture cron fires inside the capture window
    Then the DO named "gw:38" receives a capture tick carrying the internal secret

  Scenario: Replay without the secret is refused
    When a client opens a replay socket for "gw36-test" at speed "10" without the secret
    Then the response status is 403
    And no live DO is addressed

  Scenario: Replay with the secret reaches its own DO
    When a client opens a replay socket for "gw36-test" at speed "10" with the secret
    Then the request is forwarded to the DO named "replay:gw36-test:36:10"

  Scenario: Replay with the secret still needs an allowed speed
    When a client opens a replay socket for "gw36-test" at speed "7" with the secret
    Then the response status is 400
    And no live DO is addressed

  Scenario: Replay with the secret still needs a valid recording id
    When a client opens a replay socket for "../etc" at speed "10" with the secret
    Then the response status is 400
    And no live DO is addressed

  Scenario: Live socket opens are rate limited per IP
    Given the client IP has used its live socket allowance for this minute
    When a client opens a live socket with gw "12"
    Then the response status is 429
    And no live DO is addressed

  Scenario: A gameweek that has not started is refused while another is current
    Given the cached bootstrap says gameweek 12 is current
    When a client opens a live socket with each gw of "13", "14" and "38"
    Then every response status is 400
    And no live DO is addressed

  Scenario: The current gameweek and the one before it are served
    Given the cached bootstrap says gameweek 12 is current
    When a client opens a live socket with each gw of "12" and "11"
    Then the requests are forwarded to the DOs named "gw:12" and "gw:11"

  Scenario: A gameweek well before the current one is refused
    Given the cached bootstrap says gameweek 12 is current
    When a client opens a live socket with gw "5"
    Then the response status is 400
    And no live DO is addressed
