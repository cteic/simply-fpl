Feature: PostHog before_send hook removes FPL IDs from URL properties

  Scenario: A head-to-head page event loses both team IDs
    Given an event with "$current_url" "https://simplyfpl.com/h2h/123/456?gw=5#top"
    And the event has "$pathname" "/h2h/123/456"
    When the before_send hook runs
    Then "$current_url" is "https://simplyfpl.com/h2h/:id/:id"
    And "$pathname" is "/h2h/:id/:id"

  Scenario: A rivals page event loses the league ID everywhere it appears
    Given an event with "$current_url" "https://simplyfpl.com/rivals/789"
    And the event has "$referrer" "https://simplyfpl.com/rivals/789"
    And the event has "$prev_pageview_pathname" "/rivals/789"
    And the event sets once "$initial_current_url" "https://simplyfpl.com/rivals/789"
    When the before_send hook runs
    Then "$current_url" is "https://simplyfpl.com/rivals/:id"
    And "$referrer" is "https://simplyfpl.com/rivals/:id"
    And "$prev_pageview_pathname" is "/rivals/:id"
    And the set-once "$initial_current_url" is "https://simplyfpl.com/rivals/:id"

  Scenario: Non-URL properties and direct traffic are left alone
    Given an event with "$current_url" "https://simplyfpl.com/"
    And the event has "$referrer" "$direct"
    And the event has "gameweek" "12"
    When the before_send hook runs
    Then "$current_url" is "https://simplyfpl.com/"
    And "$referrer" is "$direct"
    And "gameweek" is "12"

  Scenario: A dropped event stays dropped
    Given no event
    When the before_send hook runs
    Then the hook returns null
