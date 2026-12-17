Feature: Gameweek log

  Goal alerts disappear after a few seconds. The gameweek log keeps every event
  for the squad until the gameweek ends, so a manager can scroll back to what
  happened at the early kick-off.

  Scenario: The newest event goes to the top
    Given a log with a goal seen at 13:40
    When an assist is detected at 14:05
    Then the assist is first and the goal is second
    And the assist is stamped 14:05

  Scenario: Events from one refresh keep their order
    Given an empty log
    When a goal and a bonus are detected together
    Then the goal is first and the bonus is second

  Scenario: An event already in the log is not added twice
    Given a log with a goal seen at 13:40
    When the same goal is detected again at 13:41
    Then the log is unchanged
    And the goal keeps its 13:40 stamp

  Scenario: A refresh with nothing new leaves the log as it was
    Given a log with a goal seen at 13:40
    When a refresh brings no events
    Then the log is unchanged

  Scenario: A full log drops its oldest event
    Given a full log
    When a new event is detected
    Then the log is still full
    And the oldest event is gone
