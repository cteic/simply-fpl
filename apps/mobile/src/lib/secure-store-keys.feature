Feature: Saved preferences use keys SecureStore accepts

  expo-secure-store rejects any key outside letters, digits, ".", "-" and
  "_". A rejected key fails silently, so the theme and language a manager
  picks would reset on every launch.

  Scenario: The theme key is accepted by SecureStore
    Given the key the app stores the theme under
    Then SecureStore accepts the key

  Scenario: The language key is accepted by SecureStore
    Given the key the app stores the language under
    Then SecureStore accepts the key

  Scenario: A shared key with a colon is made safe
    Given the shared storage key "simplyfpl:theme"
    When it is converted for SecureStore
    Then the key is "simplyfpl_theme"
