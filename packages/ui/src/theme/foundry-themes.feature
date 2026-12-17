Feature: SimplyFPL colours come from the shared design-token roles

  The Quiet and Bold palettes are built with createTheme from @cteic/tokens,
  and the colour tokens read their values from those roles. The move must not
  change any colour the app paints, and both palettes must pass the WCAG AA
  contrast audit.

  Scenario: Every colour token keeps its value
    Given the colour tokens
    Then each token has the same value it had before the move

  Scenario: Quiet passes the contrast audit
    Given the "quiet" palette
    Then the audit finds no contrast failures

  Scenario: Bold passes the contrast audit
    Given the "bold" palette
    Then the audit finds no contrast failures
