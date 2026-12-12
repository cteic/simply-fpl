Feature: Rivals pre-warm cron pages through tracked leagues

  The hourly rivals pre-warm primes tracked-league picks into KV. It reads
  user_leagues one page of 30 rows per tick, keeps its place in a KV cursor,
  and caps how many FPL picks fetches run at once.

  Scenario: One tick warms at most 30 leagues
    Given 75 distinct leagues are tracked
    When the rivals warm cron runs once
    Then at most 30 leagues are warmed
    And the user_leagues request asks for a page of 30 rows

  Scenario: The cursor advances across ticks and visits every league
    Given 75 distinct leagues are tracked
    When the rivals warm cron runs 3 times
    Then every tracked league is warmed exactly once
    And the cursor wraps back to the start

  Scenario: Picks fetches for one league are capped at 5 in flight
    Given 1 tracked league with 50 entries
    When the rivals warm cron runs once
    Then all 50 entries have their picks warmed
    And no more than 5 picks fetches are in flight at once

  Scenario: A league already warmed this gameweek is skipped
    Given 1 tracked league that was already warmed this gameweek
    When the rivals warm cron runs once
    Then the league standings are not fetched

  Scenario: A worst-case tick stays under half the Workers subrequest limit
    Given 75 tracked leagues with 50 entries each and nothing warmed
    When the rivals warm cron runs once
    Then the tick makes at most 5000 fetch and KV calls
