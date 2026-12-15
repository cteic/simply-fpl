Feature: Frank's system prompt carries no prompt-cache marker

  The context block holds the asker's own team, so no other request reads it
  back from the prompt cache. A cache write costs more than plain input, so a
  marker on that block only adds cost.

  Scenario: no block of Frank's system prompt is marked for the prompt cache
    Given weekly context, the asker's team and retrieved facts
    When Frank builds the system prompt
    Then the prompt holds the weekly context, the team and the facts
    And no block carries cache_control
