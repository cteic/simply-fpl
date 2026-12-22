Feature: Header More menu

  Feature flags can add more nav links than the header fits. The header keeps
  the first four inline and folds the rest into a "More" menu at the end of
  the row. With few links nothing changes: there is no More button.

  Scenario: Flags on, the overflow links move into the More menu
    Given every nav feature flag is on and a signed-in manager has a team
    When the header renders
    Then the inline links are "Leagues, Prices, Planner, Scout"
    And the header shows a More button
    And "Deadline" and "Settings" are not inline links
    And the open More menu lists "Deadline, Settings"

  Scenario: Flags off with few links, there is no More button
    Given every nav feature flag is off and a manager has a team
    When the header renders
    Then the inline links are "Leagues"
    And the header shows no More button

  Scenario: The active route is marked inside the More menu
    Given every nav feature flag is on and a signed-in manager has a team
    And the current page is "/deadline"
    When the More menu is open
    Then the "Deadline" menu link is marked as the current page
    And the "Settings" menu link is not marked as the current page
    And the More button is styled as active

  Scenario: The More menu is keyboard accessible
    Given every nav feature flag is on and a signed-in manager has a team
    When the header renders
    Then the More button is a button with aria-expanded "false"
    When the More menu is open
    Then the More button has aria-expanded "true" and controls the menu
    And every menu entry is a link with an href, so Tab reaches it
    And pressing Escape closes the menu and returns focus to the More button
    And pressing Tab keeps the browser default

  Scenario: A team ID alone unlocks the Touchline shortcuts and theme switcher
    Given a saved team without a signed-in session
    When the Touchline header renders with a theme picker
    Then the header links home and offers More
    And the dock highlights leagues while viewing rivals
    And opening More exposes the current theme and three alternatives
