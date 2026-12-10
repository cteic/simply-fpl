Feature: Season retrieval over MCP

  The same retrieval that grounds Frank is exposed as an MCP tool, so an
  external agent can ask about the archived season and cite the facts it used.
  An empty result must read as "not available" rather than as zero, or an agent
  will report a blank as a real figure.

  Scenario: An agent retrieves a player's gameweek and gets citable facts
    Given the season retrieval tool pointed at the worker
    When the agent calls it with "How many points did Haaland score in gameweek 12?"
    Then the tool result is not an error
    And the result carries the fact id "player-gameweek:430:12"
    And the result tells the agent to cite the ids it uses
    And the result names the only season the archive covers

  Scenario: An empty archive result is labelled as unavailable, not zero
    Given the season retrieval tool pointed at the worker
    And the worker finds no facts
    When the agent calls it with "What is the capital of Mongolia?"
    Then the tool result is not an error
    And the fact count is 0
    And the result tells the agent not to state a figure

  Scenario: A statistic the archive does not record is named to the agent
    Given the season retrieval tool pointed at the worker
    And the worker reports expected goals as unavailable
    When the agent calls it with "What was Haaland's xG in gameweek 12?"
    Then the tool result is not an error
    And the result lists expected goals as unavailable
    And the result tells the agent that figure is not available

  Scenario: The requested number of facts is passed upstream and capped
    Given the season retrieval tool pointed at the worker
    When the agent calls it asking for 500 facts
    Then the worker is asked for 20 facts

  Scenario: A question that is too short is rejected without calling the worker
    Given the season retrieval tool pointed at the worker
    When the agent calls it with ""
    Then the tool result is an error
    And the worker is never called

  Scenario: An unreachable worker surfaces as a tool error
    Given the season retrieval tool pointed at the worker
    And the worker is failing
    When the agent calls it with "How many points did Haaland score in gameweek 12?"
    Then the tool result is an error

  Scenario: The tool is advertised to agents alongside the live-rank tool
    Given the season retrieval tool pointed at the worker
    When the agent lists the available tools
    Then "search_season_data" is one of them
    And its schema requires a question
