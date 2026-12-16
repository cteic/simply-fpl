Feature: League table numbers line up

  Every number in a league table uses DM Mono, and the manager's own row
  keeps its rank in the same column as every other row.

  Scenario: The YOU row's accent bar does not push its rank right
    Given the manager's own row with its accent bar
    When its left inset is measured
    Then it equals the left padding of every other row

  Scenario: Numbers with no font weight still use DM Mono on the phone
    Given the native font families
    When the mono family is read
    Then it names the "DMMono-Regular" face rather than a CSS font stack
