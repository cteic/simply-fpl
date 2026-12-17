Feature: Screens keep content out from under the status bar

  Screens with no native header draw right up to the top of the phone. The
  status bar inset must sit outside the scroll view, or scrolled content
  slides under the clock and battery.

  Scenario: A headerless screen pins the status bar inset outside the scroll
    Given a screen with no native header on a phone with a 62pt status bar
    When the screen padding is worked out
    Then the fixed frame is padded by 62pt
    And the scrolling content starts 6pt below it

  Scenario: A screen under a native header needs no status bar inset
    Given a screen under a native header on a phone with a 62pt status bar
    When the screen padding is worked out
    Then the fixed frame is padded by 0pt
    And the scrolling content starts 12pt below it
