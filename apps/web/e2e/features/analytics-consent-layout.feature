Feature: Analytics consent banner layout

  The consent banner sits along the bottom of the screen. On a wide screen
  its text sits beside the Decline and Accept buttons; on a phone the buttons
  move below the text. Either way the buttons are never drawn over the text.

  Background:
    Given I have no analytics consent cookie

  Scenario Outline: The consent banner text and buttons do not overlap at <width> px wide
    When I open the home page at <width> px wide
    Then the consent banner shows its text and both buttons
    And no two pieces of text in the consent banner overlap
    And neither consent button covers the banner text
    And the consent banner text has room for every line

    Examples:
      | width |
      | 1280  |
      | 390   |
