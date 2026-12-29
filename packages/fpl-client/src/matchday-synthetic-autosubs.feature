Feature: Synthetic matchday autosub cases

  Fictional squads and fixtures for bench order, formation limits, double
  gameweeks and substitutes who have not played yet.

  # Autosubs

  Scenario: The first substitute in bench order comes on before the second
    Given a starting midfielder who did not play
    And a bench defender and a bench midfielder who both played
    When I apply autosubs
    Then the bench defender takes the place in the starting XI
    And the bench midfielder stays on the bench

  Scenario: Two absent starters are replaced in bench order and each substitute is used once
    Given two starting midfielders who did not play
    And three outfield substitutes who all played
    When I apply autosubs
    Then the first two outfield substitutes come on in bench order
    And the third outfield substitute stays on the bench

  Scenario: A substitute who would break the formation is passed over for the next one
    Given a 3-5-2 whose starting defender did not play
    And a bench forward ahead of a bench defender who both played
    When I apply autosubs
    Then the bench defender comes on for the absent defender
    And the bench forward stays on the bench

  Scenario: A lone forward is replaced only by a forward
    Given a 5-4-1 whose only forward did not play
    And a bench defender and a bench midfielder ahead of a bench forward who all played
    When I apply autosubs
    Then the bench forward comes on for the absent forward
    And the other two substitutes stay on the bench

  Scenario: A double-gameweek starter who missed both matches is substituted
    Given a starting midfielder on 0 minutes whose two matches have both finished
    And a first substitute who played
    When the post-subs picks are projected
    Then the first substitute replaces the starting midfielder

  Scenario: A double-gameweek substitute who played his first match is a valid replacement
    Given a starting midfielder on 0 minutes whose match has finished
    And a first substitute who played his first match and has a second still to kick off
    When the post-subs picks are projected
    Then the first substitute replaces the starting midfielder
    And the first substitute counts once

  Scenario: A substitute who has not played yet keeps his place in the queue
    Given a starting midfielder on 0 minutes whose match has finished
    And a first substitute whose match has not kicked off
    And a second substitute who played
    When the post-subs picks are projected
    Then the first substitute replaces the starting midfielder
    And the second substitute stays on the bench

  Scenario: A substitute whose match ends without him gives way to the next one
    Given a starting midfielder on 0 minutes whose match has finished
    And a first substitute on 0 minutes whose match has finished
    And a second substitute who played
    When the post-subs picks are projected
    Then the second substitute replaces the starting midfielder
    And the first substitute stays on the bench
