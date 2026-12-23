Feature: Theme-compatible TODO appearance
  Scenario Outline: Task lists and status states match the approved appearance
    Given the TODO view is open
    And the visual test uses the "<theme>" theme
    When I open the "Today" list
    Then the "today" view should match its visual snapshot
    When I open the "Scheduled" list
    Then the "scheduled" view should match its visual snapshot
    When I open the "Inbox" list
    Then the "inbox" view should match its visual snapshot
    When I open the "Someday/Maybe" list
    Then the "someday" view should match its visual snapshot
    When a vault reindex is paused
    Then I should see the loading state without tasks
    And the "loading" view should match its visual snapshot
    When the vault reindex finishes
    Given all tasks in my vault are complete
    Then I should see the empty state "No someday tasks"
    And the "empty" view should match its visual snapshot

    Examples:
      | theme |
      | light |
      | dark |
      | custom-dark |
