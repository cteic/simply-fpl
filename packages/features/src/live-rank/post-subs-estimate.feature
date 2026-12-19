Feature: Post-subs live rank
  The live-rank hero shows the estimated rank and, under it, the rank once
  automatic substitutions are applied. A starter whose match has not kicked
  off has not missed anything yet, so he must not be substituted. Once his
  match is under way, 0 minutes counts as not playing and he is substituted.

  Scenario: A starter whose match has not kicked off keeps his place
    Given a starting midfielder on 0 minutes whose match has not kicked off
    And a bench midfielder who has played and scored 8 points
    When the live and post-subs ranks are estimated
    Then the post-subs rank equals the live rank

  Scenario: A starter whose match is over with no minutes is substituted
    Given a starting midfielder on 0 minutes whose match has finished
    And a bench midfielder who has played and scored 8 points
    When the live and post-subs ranks are estimated
    Then the post-subs rank is better than the live rank

  Scenario: A starter on 0 minutes whose match is in progress is substituted
    Given a starting midfielder on 0 minutes whose match is in progress
    And a bench midfielder who has played and scored 8 points
    When the live and post-subs ranks are estimated
    Then the post-subs rank is better than the live rank
