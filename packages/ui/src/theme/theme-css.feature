Feature: Theme tokens reach the web page

  The web app paints colours through theme CSS variables. Each app theme must
  get a selector that matches the page, theme classes must be written to the
  page, and components with a transition must keep their colours and borders.

  Scenario: Every app theme gets a CSS selector
    Given the generated design-system CSS
    Then it has a rule for the "stadium" theme
    And it has a rule for the "bold" theme
    And it has a rule for the "quiet" theme
    And it has a rule for the "touchline" theme

  Scenario: Theme classes are written to the page
    Given the Tamagui settings
    Then theme class names are not turned off

  Scenario: Web animations keep animatable styles
    Given the animation driver used on web
    Then it writes styles as CSS
