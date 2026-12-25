Feature: Configure the due date format

  Scenario: Edit an existing due date marker and preview the completed date pattern
    Given the date tag format is "[due %date%]"
    When I open Vault Todos settings
    Then the due date example should be "[due 2026-04-09]"
    When I enter the date pattern "dd/MM/yyy"
    Then the due date format cannot be saved
    When I complete the date token "yyyy"
    Then the due date example should be "[due 09/04/2026]"
    When I save the due date format
    And I close Vault Todos settings
    And I open Vault Todos settings
    Then the due date example should be "[due 09/04/2026]"
