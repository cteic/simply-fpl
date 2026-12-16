Feature: Landing feature cards fill a phone's width

  Scenario: Cards span the full width with no cap
    Given the landing feature cards on a phone
    Then each card spans the full width with no width cap
