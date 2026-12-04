Feature: Head to head picks its state before hydration

  Regression: the view decided between the matchup and the invalid-URL message
  in a client effect, so the server HTML held only a "Loading…" shell. The real
  state painted seconds after the first paint, and a valid pair path could
  flash "Invalid team IDs in URL" on its way there.

  Scenario: A bare head-to-head page explains what the URL needs
    When I visit the bare head-to-head page
    Then I see that the URL needs two team IDs

  Scenario: A pair path never shows the invalid-URL message
    When I visit the head-to-head page for two managers
    Then I never see the invalid-URL message
