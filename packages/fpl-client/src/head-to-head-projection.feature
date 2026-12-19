Feature: Projected autosubs during a gameweek
  The post-subs view and the head-to-head projection share one rule. A
  starter on 0 minutes keeps his place until his match kicks off. Once it
  has kicked off, 0 minutes counts as not playing and he is substituted.

  Scenario: A starter whose match has not kicked off keeps his place
    Given a starting midfielder on 0 minutes whose match has not kicked off
    And a bench midfielder who has played 90 minutes
    When the post-subs picks are projected
    Then the starting midfielder stays in the starting XI

  Scenario: A starter on 0 minutes whose match is in progress is substituted
    Given a starting midfielder on 0 minutes whose match is in progress
    And a bench midfielder who has played 90 minutes
    When the post-subs picks are projected
    Then the bench midfielder replaces the starting midfielder

  Scenario: A starter with a second match still to kick off keeps his place
    Given a starting midfielder on 0 minutes whose first match is in progress
    And his second match this gameweek has not kicked off
    And a bench midfielder who has played 90 minutes
    When the post-subs picks are projected
    Then the starting midfielder stays in the starting XI

  Scenario: A captain on 0 minutes whose match is in progress hands over the armband
    Given a captain on 0 minutes whose match is in progress
    And a vice-captain who has played 90 minutes
    When the post-subs picks are projected
    Then the vice-captain counts double

  Scenario: The head-to-head projection substitutes the same in-play starter
    Given a starting midfielder on 0 minutes whose match is in progress
    And a bench midfielder who has played 90 minutes
    When the head-to-head multipliers are projected
    Then the starting midfielder counts 0 times
    And the bench midfielder counts once
