Feature: Native feature surfaces follow the chosen theme

  React Native cannot draw the web's CSS gradients, so native hero and page
  header surfaces draw linear gradient stops picked from the active theme.
  Every theme must give a visibly different surface, or the theme picker
  does nothing on the phone.

  Scenario: Touchline draws its night sky
    Given the active theme is "touchline"
    When the native feature surface is resolved
    Then the gradient starts at "#1B3845" and ends at "#03101B"
    And the web surface uses the same colours

  Scenario: Stadium draws the teal gradient
    Given the active theme is "stadium"
    When the native feature surface is resolved
    Then the gradient starts at "#1A8A6E" and ends at "#0B4F49"

  Scenario: Bold draws the dark broadcast gradient
    Given the active theme is "bold"
    When the native feature surface is resolved
    Then the gradient starts at "#1B1B17" and ends at "#070706"

  Scenario: Quiet draws no gradient
    Given the active theme is "quiet"
    When the native feature surface is resolved
    Then there is no gradient
    And the surface has a 1pt border

  Scenario: An unknown theme name falls back to Touchline
    Given the active theme is "unrecognised"
    When the native feature surface is resolved
    Then the gradient starts at "#1B3845" and ends at "#03101B"
