Feature: Serve cohort aggregates over HTTP

  Bridges the cohort engine's KV snapshots to the web client. The client's
  availability gate does a HEAD on /cohorts/gw{N}/aggregates.json and the
  surfaces (threats, effective-ownership, cohort table) GET the payload. The
  route is public, so it serves the free top_10k tier only. The other tiers are
  gated to Pro and Ultimate in the database.

  Scenario: GET returns the free tier when snapshots exist
    Given KV holds cohort snapshots for gw 37 tiers "top_10k" and "overall"
    When I GET "/cohorts/gw37/aggregates.json"
    Then the response status is 200
    And the JSON body has only the tier "top_10k"

  Scenario: GET never returns a paid tier
    Given KV holds cohort snapshots for gw 37 tiers "top_100k", "overall" and "legendary"
    When I GET "/cohorts/gw37/aggregates.json"
    Then the response status is 404
    And the body names no paid tier

  Scenario: GET returns 404 when no snapshots exist for the gameweek
    Given KV holds no cohort snapshots for gw 99
    When I GET "/cohorts/gw99/aggregates.json"
    Then the response status is 404

  Scenario: HEAD returns 200 when at least one tier snapshot exists
    Given KV holds cohort snapshots for gw 37 tiers "top_10k"
    When I HEAD "/cohorts/gw37/aggregates.json"
    Then the response status is 200

  Scenario: HEAD returns 404 when no snapshot exists
    Given KV holds no cohort snapshots for gw 99
    When I HEAD "/cohorts/gw99/aggregates.json"
    Then the response status is 404
