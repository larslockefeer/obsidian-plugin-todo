Feature: README screenshots
  Scenario: Today combines tasks from two source notes
    Given the TODO view is open
    And the README task examples are loaded
    When I open the "Today" list
    Then I capture the README screenshot "today"
