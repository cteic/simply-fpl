Feature: vs-livefpl visual regression

  Visual guardrail for /vs-livefpl (speed comparison page). The page is
  server-rendered, so with no worker running it shows the hand-curated
  fallback figures. Screenshots the worker cannot serve are left out rather
  than shown as broken images.

  Background:
    Given the Worker returns deterministic FPL fixtures
    And the Worker returns deterministic vs-livefpl speed comparison data

  Scenario: vs-livefpl page renders with stub speed data
    Given no team is saved in storage
    When I visit the vs-livefpl page
    Then no page error should have occurred
    And no broken screenshot is shown
    And the rendered page matches the snapshot "vs-livefpl-with-stub-data"
