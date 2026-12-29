Feature: Slim fixtures projection

  buildSlimFixtures projects raw FPL fixtures down to the declared FplFixture
  shape, dropping the per-fixture stats array (and other upstream-only fields)
  that balloon once matches are live, without losing any field the FDR grid,
  bonus prediction or playing-status checks read. The one part of the stats
  array it keeps is the bps list of a fixture in play, which the bonus
  prediction ranks on.

  Scenario: Slim fixtures drop the per-fixture stats blob
    Given a raw fixtures list carrying a stats array
    When the worker slims the fixtures
    Then each fixture exposes exactly the declared FplFixture fields
    And the FDR, kickoff and result fields keep their real values
    And the heavy upstream-only fields are dropped
    And a fixture in play keeps only the bps list of its stats

  Scenario: A fixture that is not in play carries no stats at all
    Given raw fixtures that are unstarted, provisionally finished and finished, each with a stats array
    When the worker slims the fixtures
    Then each of them exposes exactly the declared fields without stats

  Scenario: Malformed bps entries are dropped
    Given a raw fixture in play whose bps list holds malformed entries
    When the worker slims the fixtures
    Then only the well-formed entries are kept
