Feature: Early refresh keeps a busy FPL cache key from expiring

  A cache key that expires under load makes every request in flight miss at
  once, and each one calls FPL. A hit in the last 30 seconds of a key's life is
  served from the cache and starts one background refetch, so the key is
  rewritten before it expires. These scenarios run against an in-memory KV, a
  counting stand-in for FPL and a controlled clock. They simulate the load; they
  are not a load test of the deployed worker.

  Scenario: bootstrap-static crosses its one hour expiry with one FPL request
    Given bootstrap-static was cached by a first request
    When 200 requests arrive together 20 seconds before it expires
    And 200 more arrive 10 seconds later while that refresh is still running
    And the refresh finishes
    And 200 more arrive 1 second after the original expiry
    Then all 600 responses are cache hits
    And FPL was called once after the first fill

  Scenario: isolates that see the refresh marker share one FPL request
    Given bootstrap-static was cached by a first request
    When 50 requests reach each of 3 isolates 20 seconds before it expires
    Then FPL was called once after the first fill

  Scenario: isolates that cannot see the marker make one FPL request each
    Given bootstrap-static was cached by a first request
    And the refresh marker is not yet visible to other isolates
    When 50 requests reach each of 3 isolates 20 seconds before it expires
    Then FPL was called 3 times after the first fill

  Scenario: a cached value is never served past its TTL plus the refresh window
    Given FPL stamps each bootstrap-static body with the time it was fetched
    And FPL fails for 20 minutes around the first expiry
    When a request arrives every 7 seconds for 3 hours
    Then no served body is older than the TTL plus the refresh window
    And every cache write for the key expires one TTL after it was written

  Scenario: the response does not wait for the background refresh
    Given bootstrap-static was cached by a first request
    When a request arrives 20 seconds before it expires and FPL is slow to answer
    Then the response is a cache hit with the cached body
    And the refresh was handed to waitUntil and is still running
    And once FPL answers the key holds the new body

  Scenario: a refresh that FPL answers with a body that is not JSON keeps the cached value
    Given bootstrap-static was cached by a first request
    And FPL answers the next request with a page that is not JSON
    When a request arrives 20 seconds before it expires
    Then it is a cache hit and the refresh called FPL once
    And the key still holds the first body with its original expiry

  Scenario: live gameweek data keeps its 60 second cache and gets no early refresh
    Given the live gameweek data was cached by a first request
    When a request arrives 45 seconds later
    Then it is a cache hit and FPL is not called again
    And the live key was written with a 60 second expiry and no expiry record
    And a request 60 seconds after the first is served fresh from FPL

  Scenario: a value written without an expiry record gets no early refresh
    Given bootstrap-static was written to the cache without an expiry record
    When a request arrives 20 seconds before it expires
    Then it is a cache hit and FPL is not called
