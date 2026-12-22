Feature: Theme preference

  Scenario: Switching theme persists the choice across reloads
    Given a fresh theme store
    When the user selects the "bold" theme
    Then a reload reads back the "bold" theme

  Scenario: An explicit Stadium preference overrides Touchline
    Given a theme store containing the value "stadium"
    When the persisted theme is read
    Then the resolved theme is "stadium"

  Scenario: Touchline can be selected again
    Given a theme store containing the value "quiet"
    When the user selects the "touchline" theme
    Then the store contains "touchline"

  Scenario: An unknown stored value falls back to Touchline
    Given a theme store containing the value "neon"
    When the persisted theme is read
    Then the resolved theme is "touchline"

  Scenario: With no stored preference the default is Touchline
    Given a fresh theme store
    When the persisted theme is read
    Then the resolved theme is "touchline"

  Scenario: A saved Touchline choice is restored
    Given a theme store containing the value "touchline"
    When the persisted theme is read
    Then the resolved theme is "touchline"
