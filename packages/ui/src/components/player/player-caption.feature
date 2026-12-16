Feature: Dense pitch player caption

  On the phone pitch each player cell is 62pt wide. One line of
  "ARS · TBP · 35%" does not fit, so the ownership was cut off and the text
  ran into the next player. The caption splits into two short lines instead.

  Scenario: Club, status and ownership split across two lines
    Given a starter at "ARS · TBP" owned by 35.2% of managers
    When the dense caption is built
    Then the first line reads "ARS · TBP"
    And the second line reads "35%"

  Scenario: Partial ownership keeps its marker on the second line
    Given a starter at "LIV" owned by 20.4% of managers, partially sampled
    When the dense caption is built
    Then the first line reads "LIV"
    And the second line reads "~20%"

  Scenario: No ownership leaves a single line
    Given a starter at "MCI · TBP" with no ownership figure
    When the dense caption is built
    Then the first line reads "MCI · TBP"
    And there is no second line
