Feature: Fictional matchday brief over MCP
  Scenario: An agent explains why captaincy flipped a demo league gap
    Given a fictional captaincy swing with no account details
    When the agent calls the matchday brief tool via the MCP route
    Then the brief shows a three-point deficit turning into a one-point lead
    And the tool does not contact a live service
