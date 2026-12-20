Feature: Grounding FPL answers in the archived season data

  Frank answers questions about the 2025-26 season from facts retrieved out of
  the committed archive, and cites the facts it used. When the archive holds
  nothing relevant it must hand back no evidence at all, so the caller declines
  instead of letting the model state a figure from memory.

  Scenario: A player's gameweek is retrieved by name and gameweek number
    Given the season retriever over the archive
    When I ask "How many points did Haaland score in gameweek 12?"
    Then the top fact is the player-gameweek chunk for player 430 in gameweek 12
    And the confidence is "exact"
    And the fact text states the points he scored

  Scenario: A gameweek's highest scorer comes from a precomputed ranking
    Given the season retriever over the archive
    When I ask "Who was the top scorer in gameweek 12?"
    Then the top fact is the top-scorers chunk for gameweek 12
    And the confidence is "exact"

  Scenario: A cohort's average is retrieved for the named cohort only
    Given the season retriever over the archive
    When I ask "What did the top 10k average in gameweek 12?"
    Then the top fact is the cohort chunk for "top_10k" in gameweek 12

  Scenario: A gameweek the archive does not hold returns no evidence
    Given the season retriever over the archive
    When I ask "How many points did Haaland score in gameweek 45?"
    Then no facts are returned
    And the confidence is "none"

  Scenario: A question with nothing to do with the archive returns no evidence
    Given the season retriever over the archive
    When I ask "What is the capital of Mongolia?"
    Then no facts are returned
    And the confidence is "none"

  Scenario: A name the archive spells differently still resolves
    Given the season retriever over the archive
    When I ask "Tell me Erling Haland's GW12 score"
    Then the top fact is the player-gameweek chunk for player 430 in gameweek 12

  Scenario: A club name is not mistaken for a player surname
    Given the season retriever over the archive
    When I ask "What was the result of Arsenal against Spurs in gameweek 12?"
    Then the top fact is a fixture chunk
    And the fact text states the score line

  Scenario: Retrieved facts become a grounding block the model can quote
    Given the season retriever over the archive
    When I ask "How many points did Haaland score in gameweek 12?"
    Then the grounding block lists the facts with their chunk ids
    And the grounding block tells the model to answer only from those facts

  Scenario: The grounding block names the only season the archive covers
    Given the season retriever over the archive
    When I ask "How many points did Haaland score in gameweek 12?"
    Then the block says the facts are from the 2025-26 season
    And the block says the archive does not hold the current season

  Scenario: An empty result turns into a refusal instruction
    Given the season retriever over the archive
    When I ask "What is the capital of Mongolia?"
    Then the grounding block tells the model to say it does not know
    And the grounding block contains no numbered facts

  Scenario: A club's top scorer is that club's player, not the league's
    Given the season retriever over the archive
    When I ask "Who was Burnley's top scorer in gameweek 12?"
    Then the top fact is a club top-scorers chunk for Burnley
    And the fact names only Burnley players

  Scenario: A club's away result is found as readily as a home one
    Given the season retriever over the archive
    When I ask "What was the Everton result in gameweek 12?"
    Then the top fact is a fixture chunk
    And the fact text mentions Everton

  Scenario: A statistic the archive does not hold is named as unavailable
    Given the season retriever over the archive
    When I ask "How many points and what xG did Haaland get in gameweek 12?"
    Then the grounding block says expected goals are not recorded
    And the grounding block still carries the points fact

  Scenario: A question only about a statistic the archive does not hold gets no facts
    Given the season retriever over the archive
    When I ask "What was Haaland's xG in gameweek 12?"
    Then no facts are returned
    And the confidence is "none"
    And the grounding block says expected goals are not recorded

  Scenario: A cohort the archive only duplicates is declined
    Given the season retriever over the archive
    When I ask "How did the legendary cohort score in gameweek 24?"
    Then no facts are returned
    And the confidence is "none"

  Scenario: Each named player keeps the gameweek the question gave them
    Given the season retriever over the archive
    When I ask "Compare Salah in GW11 with Haaland in GW12" limited to 2 facts
    Then the facts are Salah in gameweek 11 and Haaland in gameweek 12

  Scenario: One gameweek named for two players applies to both
    Given the season retriever over the archive
    When I ask "Salah and Haaland in GW12" limited to 2 facts
    Then the facts are Salah in gameweek 12 and Haaland in gameweek 12

  Scenario: A player named twice keeps both of their gameweeks
    Given the season retriever over the archive
    When I ask "Compare Haaland in GW11 with Salah in GW12 and Haaland in GW13" limited to 3 facts
    Then the facts are Haaland in gameweeks 11 and 13 and Salah in gameweek 12

  Scenario: A gameweek named again for a second player belongs to both
    Given the season retriever over the archive
    When I ask "Compare Salah in GW11 and GW12 with Haaland in GW12" limited to 3 facts
    Then the facts are Salah in gameweeks 11 and 12 and Haaland in gameweek 12

  Scenario: A gameweek shared by a group stays with that group
    Given the season retriever over the archive
    When I ask "Compare Salah and Haaland in GW11 with Haaland in GW12" limited to 3 facts
    Then the facts are Salah in gameweek 11 and Haaland in gameweeks 11 and 12

  Scenario: A misspelt repeat of a player keeps its own gameweek
    Given the season retriever over the archive
    When I ask "Compare Haaland in GW11 with Salah in GW12 and Haland in GW13" limited to 3 facts
    Then the facts are Haaland in gameweeks 11 and 13 and Salah in gameweek 12
