Feature: Frank answers from retrieved season facts

  The ask route retrieves from the season archive before calling the model, so
  an answer about past data comes from the archive rather than the model's
  memory, and the facts it used come back with it. A figure the archive cannot
  support must not be stated at all.

  Scenario: a question about season data is answered from retrieved facts
    Given a signed-in Ultimate user with 0 queries this month
    And the archive retrieves a fact about Haaland in gameweek 12
    When they ask Frank a question
    Then the retrieved facts are in the prompt sent to the model
    And the prompt tells the model to answer only from those facts

  Scenario: the facts Frank cites come back with the answer
    Given a signed-in Ultimate user with 0 queries this month
    And the archive retrieves a fact about Haaland in gameweek 12
    And the model cites that fact
    When they ask Frank a question
    Then the done event carries the cited fact with its text

  Scenario: a citation the model invented is dropped
    Given a signed-in Ultimate user with 0 queries this month
    And the archive retrieves a fact about Haaland in gameweek 12
    And the model cites a fact id that was never retrieved
    When they ask Frank a question
    Then the done event carries no citations

  Scenario: a question the archive cannot answer tells the model not to guess
    Given a signed-in Ultimate user with 0 queries this month
    And the archive retrieves nothing
    When they ask Frank a question
    Then the prompt tells the model it has no facts and must not state a figure
    And exactly one AI call is made

  Scenario: retrieval being unavailable does not stop Frank answering
    Given a signed-in Ultimate user with 0 queries this month
    And the retrieval endpoint is failing
    When they ask Frank a question
    Then exactly one AI call is made
    And the stream contains a done event with Frank's advice

  Scenario: retrieval failing still forbids an unsupported historical figure
    Given a signed-in Ultimate user with 0 queries this month
    And the retrieval endpoint is failing
    When they ask Frank a question
    Then the prompt tells the model it has no facts and must not state a figure

  Scenario: retrieval hanging does not stop Frank answering
    Given a signed-in Ultimate user with 0 queries this month
    And the retrieval endpoint never responds
    When they ask Frank a question
    Then exactly one AI call is made
    And the prompt tells the model it has no facts and must not state a figure

  Scenario: the retrieved facts are not cached as part of the reusable prompt
    Given a signed-in Ultimate user with 0 queries this month
    And the archive retrieves a fact about Haaland in gameweek 12
    When they ask Frank a question
    Then the facts block carries no cache_control
