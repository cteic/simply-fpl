Feature: Number formatting

  Scenario: English ordinals take the right suffix
    When I format the ordinals 1, 2, 3, 4, 11, 12, 13, 21, 22, 23 and 101 in "en"
    Then the results are "1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 23rd, 101st"

  Scenario: Other locales take their own suffix
    When I format the ordinal 1 and 2 in "fr", 3 in "de", 4 in "es" and 5 in "ja"
    Then the results are "1er, 2e, 3., 4.º, 5"

  Scenario: Ordinals format on a runtime without plural rules
    Given the runtime has no Intl.PluralRules
    When I format the ordinal 2 in "en"
    Then the result is "2nd"

  Scenario: A negative French ordinal keeps the first-place suffix
    When I format the ordinal -1 in "fr"
    Then the result is "-1er"

  Scenario: A fixed number of decimals follows the locale
    When I format 33.25 to one decimal in "en" and "de"
    Then the results are "33.3" and "33,3"
