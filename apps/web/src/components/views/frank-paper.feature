Feature: Frank’s weekly paper

  Scenario: Read the current edition under the Tuesday cover
    Given Frank has two captain picks, one transfer and a chip note
    When I open Frank in Touchline
    Then I see the cover, gameweek, advice in feed order, disclaimer and Ask Frank
