Feature: Rivals pre-warm cron pages through tracked leagues

  The hourly rivals pre-warm primes tracked-league picks into KV. It reads
  user_leagues one page of 30 rows per tick, keeps its place in a KV cursor,
  and caps how many FPL picks fetches run at once. Picks are fixed once the
  gameweek deadline passes, so while a gameweek is live the warm stores them
  under their own fixed key, which outlives the hourly cadence. The full picks
  response keeps the proxy's 60 s TTL, because its points and rank move live.

  Scenario: One tick warms at most 30 leagues
    Given 75 distinct leagues are tracked
    When the rivals warm cron runs once
    Then at most 30 leagues are warmed
    And the user_leagues request asks for a page of 30 rows

  Scenario: The cursor advances across ticks and visits every league
    Given 75 distinct leagues are tracked
    When the rivals warm cron runs 3 times
    Then every tracked league is warmed exactly once
    And a fourth run starts again from the first 30 leagues

  Scenario: Picks fetches for one league are capped at 5 in flight
    Given 1 tracked league with 50 entries
    When the rivals warm cron runs once
    Then all 50 entries have their picks in the cache
    And no more than 5 picks fetches are in flight at once

  Scenario: A league warmed earlier this gameweek is warmed again
    Given 1 tracked league that was already warmed this gameweek
    When the rivals warm cron runs once
    Then the league standings are fetched
    And all 50 entries have their picks in the cache

  Scenario: A tick without a current gameweek keeps its page for the next tick
    Given 75 distinct leagues are tracked
    And the FPL bootstrap request fails once
    When the rivals warm cron runs twice
    Then the second run warms the first 30 leagues

  Scenario: A worst-case tick stays under half the Workers subrequest limit
    Given 75 tracked leagues with 50 entries each and nothing warmed
    When the rivals warm cron runs once
    Then the tick makes at most 5000 fetch and KV calls

  Scenario: Picks warmed during a live gameweek go to a fixed key that lives until the next deadline
    Given 1 tracked league with 50 entries
    And the current gameweek deadline has passed and it has not finished
    When the rivals warm cron runs once
    Then every entry has fixed picks that live until the next deadline
    And no full picks response is cached past the proxy TTL

  Scenario: The fixed key is capped at seven days when there is no next gameweek
    Given 1 tracked league with 50 entries
    And the current gameweek is live and is the last of the season
    When the rivals warm cron runs once
    Then every fixed picks entry lives seven days

  Scenario: Picks warmed before the deadline keep the short proxy TTL
    Given 1 tracked league with 50 entries
    And the current gameweek deadline is still ahead
    When the rivals warm cron runs once
    Then every warmed picks entry expires after 60 seconds
    And no fixed picks are stored

  Scenario: Picks warmed after the gameweek finishes are not stored as fixed
    Given 1 tracked league with 50 entries
    And the current gameweek has finished
    When the rivals warm cron runs once
    Then every warmed picks entry expires after 60 seconds
    And no fixed picks are stored
    And the gameweek is marked retired for fixed picks
