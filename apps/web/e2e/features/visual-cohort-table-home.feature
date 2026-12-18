Feature: Home cohort comparison table visual regression

  The cohort comparison table renders on / below the scoreboard whenever a team
  ID is saved. The no-aggregates state is covered by the home-with-team
  snapshot in prod-routes-render; this feature gates the real-data state.

  Background:
    Given the Worker returns deterministic FPL fixtures

  Scenario: Home cohort table renders with real cohort aggregate data
    Given a team id is saved in storage
    And the Worker returns deterministic cohort aggregates for gameweek 37
    When I visit the home page
    Then no page error should have occurred
    And the rendered page with the live pitch matches the snapshot "home-cohort-real-data"
