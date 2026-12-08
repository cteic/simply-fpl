Feature: Frank on-demand ask daily budget and free tier

  Every question holds tokens out of a shared daily budget before the AI
  service is called. Free users can ask once the free tier is switched on,
  within their own weekly allowance.

  Scenario: the daily budget ends up holding what the answer really cost
    Given a signed-in Ultimate user with 0 queries this month
    When they ask Frank a question
    Then the daily budget holds the tokens the answer used

  Scenario: a request the daily budget cannot cover makes no AI call
    Given a signed-in Ultimate user with 0 queries this month
    And the daily token budget is nearly spent
    When they ask Frank a question
    Then no AI call is made
    And the reply says the daily budget is reached
    And no quota row is left behind

  Scenario: concurrent asks cannot spend past the daily budget
    Given a signed-in Ultimate user with 0 queries this month
    And the daily token budget has room for exactly one question
    When they ask Frank two questions concurrently
    Then exactly one AI call is made

  Scenario: an AI failure hands the daily reservation back
    Given a signed-in Ultimate user with 0 queries this month
    And the AI service is failing
    When they ask Frank a question
    Then the daily budget holds nothing

  Scenario: Frank still answers when the budget function is not deployed
    Given a signed-in Ultimate user with 0 queries this month
    And the budget function is unavailable
    When they ask Frank a question
    Then exactly one AI call is made

  Scenario: a free user is turned away while the free tier is off
    Given a signed-in free user with 0 queries this week
    When they ask Frank a question
    Then the response status is 402
    And no AI call is made

  Scenario: a free user gets an answer once the free tier is on
    Given a signed-in free user with 0 queries this week
    And the free tier is switched on
    When they ask Frank a question
    Then exactly one AI call is made
    And the reply reports the weekly free allowance

  Scenario: a free user who has used the week's allowance is told what would lift it
    Given a signed-in free user with 3 queries this week
    And the free tier is switched on
    When they ask Frank a question
    Then the response status is 429
    And no AI call is made
    And the reply names the weekly limit and the tier that lifts it
