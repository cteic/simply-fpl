Feature: Rivals board — mobile
  The rivals board opens from the Leagues tab or a link, and every failure on
  the way offers a way back. These scenarios need a device, so
  .maestro/leagues-rivals.yaml and .maestro/rivals-navigation.yaml automate them.

  Background:
    Given team 1 is saved
    And team 1 plays in the classic league "The Office Bantz" (200001)

  Scenario: View rivals opens the board for the selected league
    Given the Leagues tab shows "The Office Bantz"
    When the manager taps "View rivals"
    Then the rivals board for "The Office Bantz" opens
    And going back returns to the Leagues tab

  Scenario: A link opens the board on a cold start
    Given the app is closed
    When the link simplyfpl://rivals/200001 is opened
    Then the rivals board for "The Office Bantz" opens
    And going back returns to the tabs

  Scenario: A malformed league ID leads back to the leagues
    When the link simplyfpl://rivals/12abc is opened
    Then the board says the link does not point to a league
    And "Back to leagues" opens the Leagues tab

  Scenario: A league that does not exist leads back to the leagues
    When the link simplyfpl://rivals/999999999 is opened
    Then the board says the league could not be found
    And "Back to leagues" opens the Leagues tab

  Scenario: An unknown link opens the not-found screen
    When the link simplyfpl://no-such-page is opened
    Then the not-found screen opens
    And "Go home" opens the Home tab
