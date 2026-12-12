Feature: Serving retrieval over the archived season

  The worker owns the season retrieval index, so Frank and the MCP tool read
  the same facts through one endpoint. A query the archive cannot answer must
  come back with no citations and a grounding block that tells the model to
  decline.

  Scenario: A question about a player's gameweek returns cited facts
    When the worker is asked to retrieve "How many points did Haaland score in gameweek 12?"
    Then the status is 200
    And the top citation is "player-gameweek:430:12"
    And the confidence is "exact"
    And the grounding block names the chunk ids

  Scenario: The resolved slots are reported alongside the facts
    When the worker is asked to retrieve "What did the top 10k average in gameweek 12?"
    Then the resolved gameweeks are 12
    And the resolved cohorts include "top_10k"

  Scenario: A question the archive cannot answer returns no citations
    When the worker is asked to retrieve "What is the capital of Mongolia?"
    Then the status is 200
    And there are no citations
    And the confidence is "none"
    And the grounding block tells the model to say it does not know

  Scenario: A statistic the archive does not record is listed as unavailable
    When the worker is asked to retrieve "What was Haaland's xG in gameweek 12?"
    Then there are no citations
    And the unavailable figures include "expected goals (xG)"

  Scenario: A missing query is rejected
    When the worker is asked to retrieve ""
    Then the status is 400

  Scenario: The number of facts returned is capped
    When the worker is asked to retrieve "Haaland" with a limit of 500
    Then at most 20 citations are returned

  Scenario: A limit that is not a positive integer falls back to the default
    When the worker is asked to retrieve "Haaland" with a limit of "nonsense"
    Then at most 8 citations are returned
