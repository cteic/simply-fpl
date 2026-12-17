Feature: Frank answers at low effort

  Haiku 5.5 thinks at medium effort unless told otherwise, and thinking is
  billed as output. A short coaching answer does not need that depth.

  Scenario: the ask route asks the model for low effort
    Given a signed-in Ultimate user with 0 queries this month
    When they ask Frank a question
    Then the model request sets effort to low
