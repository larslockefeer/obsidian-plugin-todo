Feature: Task sources

  Scenario: Select and remove a folder exclusion in settings
    Given the TODO view is open
    And "Templates/Nested/Checklist.md" contains an inbox task called "Template checklist"
    When I open the "Inbox" list
    Then I should see "Template checklist"
    When I open Vault Todos settings
    And I select "Templates/Nested" in "Exclude files or folders" with the keyboard
    Then "Templates/Nested" should be listed under "Exclude files or folders"
    And "Templates/Nested" should not be suggested again in "Exclude files or folders"
    When I close Vault Todos settings
    Then I should not see "Template checklist"
    When I open Vault Todos settings
    Then "Templates/Nested" should be listed under "Exclude files or folders"
    When I remove "Templates/Nested" from "Exclude files or folders"
    And I close Vault Todos settings
    Then I should see "Template checklist"

  Scenario: Limit results to a note and react to folder moves
    Given the TODO view is open
    And "Projects/Active/Checklist.md" contains an inbox task called "Project checklist"
    And "Miscellaneous.md" contains an inbox task called "Miscellaneous checklist"
    When I open the "Inbox" list
    Then I should see "Project checklist"
    And I should see "Miscellaneous checklist"
    When I open Vault Todos settings
    And I select "Projects/Active/Checklist.md" in "Include files or folders" with the keyboard
    And I close Vault Todos settings
    Then I should see "Project checklist"
    And I should not see "Miscellaneous checklist"
    When I rename the vault folder "Projects/Active" to "Moved"
    Then I should not see "Project checklist"
    When I rename the vault folder "Moved" to "Projects/Active"
    Then I should see "Project checklist"
