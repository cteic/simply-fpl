Feature: Rivals differentials layout

  The differentials panel under the rivals board shows the picks only you own
  and the picks only your rival owns side by side, then the captaincy
  comparison. Each section keeps its own space: nothing is drawn on top of
  anything else, on desktop or on a phone.

  Background:
    Given my team ID 12345 is stored in local storage
    And the Worker returns bootstrap static data naming every picked player
    And the Worker returns live gameweek data for the rivals view
    And the Worker returns a 20-manager league standings response for league 999
    And the Worker returns picks for every rival entry in the window

  Scenario Outline: The differentials sections do not overlap at <width> px wide
    When I open the rivals page for league 999 at <width> px wide
    Then the differentials panel shows both pick lists and the captaincy row
    And no two pieces of text in the differentials panel overlap
    And the differentials sections do not overlap one another

    Examples:
      | width |
      | 1280  |
      | 960   |
      | 390   |

  Scenario Outline: The pick lists sit side by side at <width> px wide
    When I open the rivals page for league 999 at <width> px wide
    Then the yours and theirs pick lists sit side by side

    Examples:
      | width |
      | 1280  |
      | 960   |
