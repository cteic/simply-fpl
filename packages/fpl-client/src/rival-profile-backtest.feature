Feature: Captain prediction backtest (RFC 008 section 7)

  Scenario: The captain rule is measured against both baselines on the archived league
    Given the archived 2025-26 season for league 99000001
    When I predict every manager's captain for every gameweek from 6 using earlier gameweeks only
    Then every manager and gameweek with archived picks is scored
    And top-1 accuracy is printed for the rule, the most-captained baseline and the repeat baseline
