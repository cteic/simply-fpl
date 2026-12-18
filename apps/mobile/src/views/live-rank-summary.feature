Feature: Mobile post-subs points
  The mobile dashboard shows post-subs points next to the post-subs rank.
  Both must come from the same projected picks, so a starter whose match
  has not kicked off keeps his place in the points tile too.

  Scenario: A starter whose match has not kicked off keeps his place
    Given a starting midfielder on 0 minutes whose match has not kicked off
    And a bench midfielder who has played and scored 8 points
    When the dashboard works out its points
    Then the post-subs points equal the live points

  Scenario: A starter whose match is over with no minutes is substituted
    Given a starting midfielder on 0 minutes whose match has finished
    And a bench midfielder who has played and scored 8 points
    When the dashboard works out its points
    Then the post-subs points are higher than the live points

  Scenario: Without fixtures nobody is substituted yet
    Given a starting midfielder on 0 minutes whose match has finished
    And the fixtures have not loaded
    When the dashboard works out its points
    Then the post-subs points equal the live points
