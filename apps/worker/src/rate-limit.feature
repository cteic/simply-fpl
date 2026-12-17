Feature: Per-IP rate limits through the Workers Rate Limiting binding

  Each rule has its own binding in wrangler.toml with a fixed limit per
  60-second period. A request over the limit gets a 429 with Retry-After. A
  limiter that fails lets the request through rather than failing it.

  Scenario: A request under the limit goes through
    Given the status limiter allows 10 requests per minute
    When the client IP makes its 10th status request this minute
    Then the request is not rate limited

  Scenario: The request over the limit gets a 429 with Retry-After
    Given the status limiter allows 10 requests per minute
    When the client IP makes its 11th status request this minute
    Then the response status is 429
    And the Retry-After header is "60"
    And the body reports "rate_limited" with retryAfterSeconds 60

  Scenario: Routes that share a binding keep separate counters
    Given the client IP has used its prices allowance for this minute
    When the client IP requests the slim bootstrap
    Then the request is not rate limited
    And the slim limiter was asked about key "bootstrap-slim:203.0.113.7"

  Scenario: A throwing limiter lets the request through
    Given the status limiter throws on every call
    When the client IP makes a status request
    Then the request is not rate limited

  Scenario: A missing binding lets the request through
    Given the worker has no status limiter binding
    When the client IP makes a status request
    Then the request is not rate limited

  Scenario: wrangler.toml declares every binding the rules use
    When wrangler.toml is read
    Then every rule's binding has a [[ratelimits]] block with period 60
    And every namespace_id is a unique positive integer
