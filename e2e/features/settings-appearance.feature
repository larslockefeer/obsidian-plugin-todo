Feature: Vault Todos settings appearance

  Background:
    Given the settings example date is "2026-12-24"

  Scenario Outline: Settings and date token help match the approved appearance
    Given "Projects/Templates/Checklist.md" contains an inbox task called "Template checklist"
    When I open Vault Todos settings
    Then the "empty" settings pane should match its "<mode>" visual snapshot
    When I select "Projects" in "Include files or folders" with the keyboard
    And I select "Projects/Templates/Checklist.md" in "Exclude files or folders" with the keyboard
    Then the "configured" settings pane should match its "<mode>" visual snapshot
    When I open the date token reference
    Then the date token reference should match its "<mode>" visual snapshot

    Examples:
      | mode  |
      | light |
      | dark  |
