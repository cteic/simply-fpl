Feature: Synthetic matchday scoring, armband and bonus cases

  Fictional squads, fixtures and feeds for awkward arithmetic, the armband
  and bonus that is revised. Each case chains the functions the live view uses.

  # Scoring arithmetic

  Scenario: A transfer hit larger than the gross score leaves a negative net score
    Given a squad whose only scorer is a captain on 3 points
    And an 8-point transfer hit
    When I calculate live points
    Then the net total is -2

  Scenario: A captain's negative score is doubled
    Given a squad of 2-point starters whose captain is on -1 after a red card
    When I calculate live points
    Then the net total is 18

  Scenario: Bench points count only with Bench Boost
    Given a squad of 2-point players whose last substitute has 12 points
    When I calculate live points with and without Bench Boost
    Then the total without the chip is 24
    And the total with Bench Boost is 42

  Scenario: A starter missing from the live feed adds nothing
    Given a squad of 2-point players where one starting midfielder is absent from the feed
    When I calculate live points
    Then the net total is 22

  # Captaincy

  Scenario: A captain who plays and blanks keeps the armband
    Given a captain who played 90 minutes for 1 point
    And a vice-captain on 6 points
    When I apply autosubs and calculate live points
    Then the captain still counts double
    And the vice-captain counts once
    And the net total is 26

  Scenario: Triple Captain passes to the vice-captain when the captain does not play
    Given a Triple Captain who did not play
    And a vice-captain on 6 points
    When I apply autosubs and calculate live points
    Then the vice-captain counts three times
    And the substitute for the captain counts once
    And the net total is 38

  Scenario: Triple Captain is lost when captain and vice-captain both miss out
    Given a Triple Captain and a vice-captain who both did not play
    When I apply autosubs and calculate live points
    Then no starter counts more than once
    And the net total is 22

  Scenario: A captain whose match has not kicked off keeps the armband
    Given a captain on 0 minutes whose match has not kicked off
    And a vice-captain who played
    When the post-subs picks are projected
    Then the captain still counts double
    And the vice-captain counts once

  Scenario: A vice-captain yet to play takes the armband from a captain who missed out
    Given a captain on 0 minutes whose match has finished
    And a vice-captain whose match has not kicked off
    When the post-subs picks are projected
    Then the vice-captain counts double
    And the captain is on the bench

  # Bonus

  Scenario: A three-way tie for first gives all three players three bonus points
    Given an in-play fixture with bps values 30, 30, 30 and 20
    When I predict bonus points for the fixture
    Then the bonus points are 3, 3, 3 and 0

  Scenario: Ties for first and for third are both shared
    Given an in-play fixture with bps values 40, 40, 35 and 35
    When I predict bonus points for the fixture
    Then the bonus points are 3, 3, 1 and 1

  Scenario: Bonus revised downward is followed from projection to settlement
    Given a captain on 6 points who leads his fixture on bps
    And a 4-point transfer hit
    When the fixture is in play, then provisionally finished with 3 bonus
    And the provisional bonus is corrected to 1 before the fixture settles on it
    Then the net totals are 34, 34, 30 and 30

  Scenario: Settled bonus removed by a later correction comes off the total
    Given a captain whose finished fixture settled on 9 points including 3 bonus
    When a correction removes the bonus and the feed drops to 6 points
    Then the bonus is confirmed at 3 and then at 0
    And the net totals are 38 and 32
