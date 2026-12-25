Feature: Configure the due date format

  Background:
    Given the settings example date is "2026-12-24"

  Scenario: Edit an existing due date marker and preview the completed date pattern
    Given the date tag format is "[due %date%]"
    When I open Vault Todos settings
    Then the due date example should be "[due 2026-12-24]"
    When I enter the date pattern "dd/MM/yyy"
    Then the due date format cannot be saved
    When I complete the date token "yyyy"
    Then the due date example should be "[due 24/12/2026]"
    When I save the due date format
    And I close Vault Todos settings
    And I open Vault Todos settings
    Then the due date example should be "[due 24/12/2026]"

  Scenario: Edit the date pattern from the token reference
    When I open Vault Todos settings
    And I open the date pattern editor
    Then the reference should show "MM" as "Two-digit month" with example "12"
    When I enter "dd/MM/yyyy" in the date pattern editor
    Then the date pattern editor should preview "#24/12/2026"
    When I save the date pattern from the editor
    Then the date pattern field should be "dd/MM/yyyy"
    And the due date example should be "#24/12/2026"
    When I close Vault Todos settings
    And I open Vault Todos settings
    Then the date pattern field should be "dd/MM/yyyy"
