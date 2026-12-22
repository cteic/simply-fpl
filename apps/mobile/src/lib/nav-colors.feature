Feature: Native headers match the page on every platform

  Scenario: The header bar uses the page background colour
    Given the native header options
    Then the header background is the page background "#F6F7F4"

  Scenario: Header titles are centred on Android as on iOS
    Given the native header options
    Then the header title is centred

  Scenario: Touchline uses the ink header and gold selected tab
    Given the Touchline navigation options
    Then the header matches the tab bar and active tabs use gold
