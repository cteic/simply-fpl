Feature: Head-to-head gap and swings against a rival

  Scenario: A player both managers start cancels out
    Given both managers start the same midfielder who is yet to play
    When I compute the head-to-head
    Then the gap is 0
    And there are no swings

  Scenario: Captain against plain starter gives a net multiplier of 1
    Given I captain a forward the rival only starts
    And the rival captains a forward I only start
    When I compute the head-to-head
    Then my captain is a swing for me with a net multiplier of 1
    And one goal from my captain moves the gap by 4
    And the rival's captain is a swing for them with a net multiplier of -1
    And one goal from the rival's captain moves the gap by -4

  Scenario: Triple Captain triples the captain
    Given I play Triple Captain on a forward the rival only starts
    And that forward has 5 points in a live match
    When I compute the head-to-head
    Then the gap is 8
    And my captain is a swing for me with a net multiplier of 2
    And one goal from my captain moves the gap by 8

  Scenario: Bench Boost counts the bench
    Given I play Bench Boost and the rival does not
    And my bench has scored 10 points with one bench midfielder yet to play
    When I compute the head-to-head
    Then the gap is 10
    And my bench midfielder is a swing for me with a net multiplier of 1

  Scenario: A benched differential comes on through a projected autosub
    Given a midfielder both managers start has finished without playing
    And my first outfield substitute is a defender who is yet to play
    And the rival's substitute has already scored 2 points
    When I compute the head-to-head
    Then the gap is -2
    And my substitute defender is a swing for me with a net multiplier of 1
    And one goal from my substitute defender moves the gap by 6

  Scenario: A swing is decisive only when it alone changes who leads
    Given I trail by 4 points
    And I own a differential midfielder and a differential forward who are yet to play
    When I compute the head-to-head
    Then the gap is -4
    And a goal from the midfielder is decisive
    And an assist from the midfielder is not decisive
    And a clean sheet from the midfielder is not decisive
    And a goal from the forward, which only draws level, is not decisive

  Scenario: Swings are ordered by kick-off time
    Given my differentials kick off at 17:30 and 15:00 today
    And the rival's differential kicks off tomorrow
    When I compute the head-to-head
    Then the swings are listed in kick-off order
    And 2 of my differentials and 1 of theirs remain

  Scenario: A captain who blanks hands the armband to the vice-captain
    Given my captain has finished without playing and my vice-captain has 6 points
    And the rival captains my vice-captain
    When I compute the head-to-head
    Then the gap is 0

  Scenario: A clean sheet swing is dropped once the team has conceded
    Given I own a differential defender whose live match has seen his team concede
    And I own a differential defender who is yet to play
    When I compute the head-to-head
    Then the live defender has no clean sheet swing
    And the defender yet to play has a clean sheet swing worth 4

  Scenario: A forward has no clean sheet swing
    Given I own a differential forward who is yet to play
    When I compute the head-to-head
    Then the forward has goal and assist swings only
