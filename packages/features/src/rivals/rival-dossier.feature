Feature: Rival dossier tier gating

  The dossier is one response from the Worker. What a user sees of it depends
  on their tier (RFC 008 section 6).

  Scenario: A free user sees the captain call for the first rival they open
    Given a user on the free tier who has opened no dossier this gameweek
    When they open the dossier for rival 501
    Then they can see the captain call
    And they cannot see the full profile
    And the upgrade on offer is pro

  Scenario: A free user's second rival in a gameweek is locked
    Given a user on the free tier who has opened rival 501 in gameweek 15
    When they open the dossier for rival 502 in gameweek 15
    Then they cannot see the captain call
    And rival 501 still holds the free slot for gameweek 15

  Scenario: A new gameweek frees the slot
    Given a user on the free tier who has opened rival 501 in gameweek 15
    When they open the dossier for rival 502 in gameweek 16
    Then they can see the captain call
    And rival 502 holds the free slot for gameweek 16

  Scenario: The free slot is kept per user
    Given a user on the free tier who has opened rival 501 in gameweek 15
    When a different user opens the dossier for rival 502 in gameweek 15
    Then they can see the captain call

  Scenario: A pro user sees the profile and captain call for every rival
    Given a user on the pro tier
    When they open the dossier for rival 502
    Then they can see the captain call
    And they can see the full profile
    And they cannot see Frank's plan
    And the upgrade on offer is ultimate

  Scenario: An ultimate user sees everything
    Given a user on the ultimate tier
    When they open the dossier for rival 502
    Then they can see the captain call
    And they can see the full profile
    And they can see Frank's plan
    And there is no upgrade on offer

  Scenario: The profile is removed from a free user's dossier
    Given a user on the free tier who has opened no dossier this gameweek
    When the Worker's response for rival 501 is cut down to their tier
    Then the dossier carries the captain call
    And the dossier carries no profile

  Scenario: A locked dossier carries neither the call nor the profile
    Given a user on the free tier who has opened rival 501 in gameweek 15
    When the Worker's response for rival 502 is cut down to their tier
    Then the dossier carries no captain call
    And the dossier carries no profile

  Scenario: Blocked storage still lets a free user open one rival
    Given a user on the free tier whose browser blocks storage
    When they open the dossier for rival 501 in gameweek 15
    Then they can see the captain call

  Scenario: Blocked storage still limits a free user to one rival
    Given a user on the free tier whose browser blocks storage
    And they have opened the dossier for rival 501 in gameweek 15
    When they open the dossier for rival 502 in gameweek 15
    Then they cannot see the captain call

  Scenario: Without any storage a free user is still limited to one rival
    Given a user on the free tier on a device with no storage
    And they have opened the dossier for rival 501 in gameweek 15
    When they open the dossier for rival 502 in gameweek 15
    Then they cannot see the captain call

  Scenario: Without any storage a new gameweek frees the slot
    Given a user on the free tier on a device with no storage
    And they have opened the dossier for rival 501 in gameweek 15
    When they open the dossier for rival 502 in gameweek 16
    Then they can see the captain call

  Scenario: Storage that reads but cannot be written still limits a free user to one rival
    Given a user on the free tier whose browser storage is full
    And they have opened the dossier for rival 501 in gameweek 15
    When they open the dossier for rival 502 in gameweek 15
    Then they cannot see the captain call

  Scenario: Full storage holding last gameweek's slot still limits a free user to one rival
    Given a user on the free tier whose full browser storage holds rival 400 for gameweek 14
    And they have opened the dossier for rival 501 in gameweek 15
    When they open the dossier for rival 502 in gameweek 15
    Then they cannot see the captain call

  Scenario: Last season's slot for the same gameweek does not lock this season's first rival
    Given a user on the free tier whose storage holds rival 400 for gameweek 15 of last season
    When they open the dossier for rival 501 in gameweek 15
    Then they can see the captain call

  Scenario: A claim made while storage worked still limits the user once storage is blocked
    Given a user on the free tier who has opened no dossier this gameweek
    And they have opened the dossier for rival 501 in gameweek 15
    And their browser then blocks storage
    When they open the dossier for rival 502 in gameweek 15
    Then they cannot see the captain call
