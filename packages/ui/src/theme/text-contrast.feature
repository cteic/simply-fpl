Feature: Subtle text stays readable on every theme surface

  Subtle text is the tertiary text colour: timestamps, captions and small
  meta. It is set at 9.5 to 12 px, so WCAG 2.1 AA needs a contrast ratio of
  at least 4.5 to 1 against every light surface it can sit on. It must also
  stay lighter than muted text so the text hierarchy survives.

  Scenario: Stadium subtle text meets AA on every surface
    Given the "stadium" theme
    When subtle text is measured against each of its surfaces
    Then every contrast ratio is at least 4.5 to 1
    And subtle text is lighter than muted text

  Scenario: Bold subtle text meets AA on every surface
    Given the "bold" theme
    When subtle text is measured against each of its surfaces
    Then every contrast ratio is at least 4.5 to 1
    And subtle text is lighter than muted text

  Scenario: Quiet subtle text meets AA on every surface
    Given the "quiet" theme
    When subtle text is measured against each of its surfaces
    Then every contrast ratio is at least 4.5 to 1
    And subtle text is lighter than muted text

  Scenario: Touchline subtle text meets AA on every surface
    Given the "touchline" theme
    When subtle text is measured against each of its surfaces
    Then every contrast ratio is at least 4.5 to 1
    And subtle text is lighter than muted text

  Scenario: The locked price badge is readable on every theme
    Given the locked price badge colours
    Then its text meets AA on its background in every theme

  Scenario: Touchline matchday text is legible
    Given the Touchline pitch, table and match notes
    Then each foreground and background pair meets AA for normal text
