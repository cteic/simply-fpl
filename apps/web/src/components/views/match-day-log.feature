Feature: Match-day log rows

  The match-day log on the live-rank page shows each squad event with the time
  it was seen, in the reader's own locale, beside the same label and points as
  its alert.

  Scenario: A captain's goal shows its time, label and doubled points
    Given the captain scored and it was seen at 14:05
    When the log rows are built in English
    Then the row reads 14:05, Goal, Palmer, your captain, +10
    And the row is marked positive

  Scenario: A lost clean sheet shows as a loss
    Given a defender lost a clean sheet seen at 16:20
    When the log rows are built in English
    Then the row shows the points as −1
    And the row is marked negative
