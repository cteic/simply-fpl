Feature: Live rank over MCP respects kick-off times

  The MCP live-rank tool reports points after automatic substitutions. It
  reads the gameweek's fixtures, as the live page does, so a starter whose
  match has not kicked off keeps his place. Once his match is under way,
  0 minutes counts as not playing and he is substituted.

  Scenario: The tool asks the worker for the gameweek's fixtures
    Given a squad whose starting midfielder is on 0 minutes
    And his match has not kicked off
    When an agent asks for the live rank
    Then the worker is asked for the fixtures of gameweek 3

  Scenario: A starter whose match has not kicked off is not substituted
    Given a squad whose starting midfielder is on 0 minutes
    And his match has not kicked off
    When an agent asks for the live rank
    Then the points after autosubs equal the live points

  Scenario: A starter on 0 minutes whose match is in progress is substituted
    Given a squad whose starting midfielder is on 0 minutes
    And his match is in progress
    When an agent asks for the live rank
    Then the points after autosubs include the bench midfielder's 8 points
