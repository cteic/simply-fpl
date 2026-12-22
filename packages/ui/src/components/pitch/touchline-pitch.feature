Feature: Touchline pitch
  Scenario: Real player data drives the shirts
    When the pitch shows a captain, an autosub and a substitute
    Then each player has a button with their supplied score
    And the presentation uses the captain and autosub markers with no external kit requests
  Scenario: A list switch preserves bench and ownership
    When the same squad is shown in list mode
    Then the alternate layout includes the whole squad and sampled ownership
    And the list keeps the autosub marker and names the captain once
  Scenario: The pitch follows the selected locale
    Given the German dictionary is loaded
    When the squad is shown in list mode in German
    Then the bench label and ownership use German
