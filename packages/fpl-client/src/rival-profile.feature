Feature: Rival profile and captain prediction

  Background:
    Given a field where Haaland is owned by 60 percent, Salah by 40 and Isak by 10

  Scenario: Captain loyalty counts the weeks the captain was the most-owned starter
    Given a rival who captained Haaland in 3 gameweeks and Isak in 1
    When I build the rival profile
    Then the captain loyalty is 0.75
    And the favourite captains are Haaland with 3 and Isak with 1
    And the last captain is Isak

  Scenario: Template score is the mean ownership of the starting XI
    Given a rival who captained Haaland in 2 gameweeks and Isak in 0
    When I build the rival profile
    Then the template score is 36.67

  Scenario: Hit rate and set-and-forget come from the history rows
    Given a rival whose transfers per gameweek were 0, 1, 3 and 0 with hits of 0, 0, 8 and 0
    When I build the rival profile
    Then the hit rate is 0.25
    And the set-and-forget share is 0.5
    And the free transfers estimate is 2

  Scenario: Banked free transfers are capped at five
    Given a rival who made no transfers for 8 gameweeks
    When I build the rival profile
    Then the free transfers estimate is 5

  Scenario: A wildcard week leaves the banked free transfers untouched
    Given a rival who banked 2 free transfers then made 9 transfers on a wildcard
    When I build the rival profile
    Then the free transfers estimate is 3

  Scenario: Hits when behind only counts weeks started below the user
    Given a rival who trailed the user before gameweeks 3 and 4 and took a hit in gameweek 4
    When I build the rival profile against the user's history
    Then the hits-when-behind rate is 0.5

  Scenario: Hits when behind is unknown without the user's history
    Given a rival who captained Haaland in 2 gameweeks and Isak in 0
    When I build the rival profile
    Then the hits-when-behind rate is unknown

  Scenario: Chips left respect the chip windows
    Given a season with one wildcard in gameweeks 2 to 19 and another in gameweeks 20 to 38
    And a rival who played a wildcard in gameweek 9 and has finished gameweek 19
    When I build the rival profile
    Then the chips used are a wildcard in gameweek 9
    And the chips left are one wildcard

  Scenario: Transfer timing is the median hours before the deadline
    Given a rival who made transfers 2, 10 and 30 hours before the deadline
    When I build the rival profile
    Then the transfer timing is 10 hours

  Scenario: Transfer timing is unknown for a manager with no transfers
    Given a rival who captained Haaland in 2 gameweeks and Isak in 0
    When I build the rival profile
    Then the transfer timing is unknown

  Scenario: Flagged starters come from the squad they hold now
    Given a rival whose latest gameweek was a Free Hit without the injured Salah
    When I build the rival profile
    Then the flagged starters are Salah

  Scenario: A loyal manager is predicted to captain their most-owned player
    Given a rival with captain loyalty 0.8 whose last captain was Isak
    When I predict the captain for a squad of Haaland, Salah and Isak
    Then the predicted captain is Haaland because they are loyal to the most-owned player
    And the call is marked likely

  Scenario: An injured player is never the predicted captain
    Given a rival with captain loyalty 0.8 whose last captain was Isak
    And Haaland is injured
    When I predict the captain for a squad of Haaland, Salah and Isak
    Then the predicted captain is Salah because they are loyal to the most-owned player

  Scenario: A player with no fixture is never the predicted captain
    Given a rival with captain loyalty 0.8 whose last captain was Isak
    And Haaland's team has no fixture
    When I predict the captain for a squad of Haaland, Salah and Isak
    Then the predicted captain is Salah because they are loyal to the most-owned player

  Scenario: A contrarian manager is predicted to repeat last week's captain
    Given a rival with captain loyalty 0.4 whose last captain was Isak
    When I predict the captain for a squad of Haaland, Salah and Isak
    Then the predicted captain is Isak because they repeat last week's captain
    And the call is marked hard to call

  Scenario: A contrarian manager who sold their captain gets the highest expected points
    Given a rival with captain loyalty 0.4 whose last captain was Isak
    When I predict the captain for a squad of Haaland and Salah
    Then the predicted captain is Salah because he has the highest expected points

  Scenario: No eligible player means no prediction
    Given a rival with captain loyalty 0.8 whose last captain was Isak
    And Haaland is injured
    When I predict the captain for a squad of Haaland
    Then there is no predicted captain
