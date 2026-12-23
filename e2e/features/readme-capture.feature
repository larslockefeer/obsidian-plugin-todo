Feature: README screenshots
  Scenario: Full window with task lists in light and dark mode
    Given the TODO view is open
    And the README task examples are loaded
    When I open the "Today" list
    Then I capture the README screenshot "today"
    When I open the "Scheduled" list
    Then I capture the README screenshot "scheduled"
    When I open the "Inbox" list
    Then I capture the README screenshot "inbox"
    When I open the "Someday/Maybe" list
    Then I capture the README screenshot "someday"
    When I switch the README to dark mode
    And I open the "Today" list
    Then I capture the README screenshot "dark-today"
    Then I capture the README theme gallery
