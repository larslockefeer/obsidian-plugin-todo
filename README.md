# Vault Todos

Vault Todos collects unfinished Markdown tasks from across your Obsidian vault and organises them into four lists.

1. Today
2. Scheduled
3. Inbox
4. Someday/Maybe

Keep tasks in your existing notes and review them in one sidebar on desktop or mobile.

## Features

- Collect outstanding tasks from your notes automatically as your vault changes.
- Schedule tasks using date tags and defer ideas with `#someday`.
- See overdue tasks alongside today's tasks, with dated tasks ordered by due date.
- Complete tasks directly from the sidebar, preserving the original Markdown in the source note.
- Open the note containing a task using the task's open-file icon.
- Inherit dates from daily notes and render Markdown formatting in task descriptions.
- Use the plugin with Obsidian's light and dark modes and community themes.

## Screenshots

Obsidian with the Minimal theme and the demo vault.

### Today

![Obsidian with TODO and Home improvements open side by side and tasks from both in the Today list](assets/today.png)

Today collects “Buy milk” and “Do today” from `TODO.md` and “Fix broken window” from `Projects/Home improvements.md`. The arrow beside each task opens its source note.

### Scheduled

![Full Obsidian window with the Scheduled list](assets/scheduled.png)

### Inbox

![Full Obsidian window with the Inbox list](assets/inbox.png)

### Someday/Maybe

![Full Obsidian window with the Someday/Maybe list](assets/someday.png)

### Dark mode (Minimal)

![Full Obsidian window with the Today list in dark mode](assets/dark-today.png)

## Getting started

1. In Obsidian, open **Settings → Community plugins**. Enable community plugins if prompted.
2. Select **Browse**, search for **Vault Todos**, then install and enable it.
3. Open the **Todo** view (the checkmark tab in the right sidebar). On mobile, open the right sidebar to find the view.
4. Add a Markdown checkbox task to any note in your vault. The plugin will pick it up automatically.

For example, paste these tasks into a note (adjust the dates to suit your plans):

```markdown
- [ ] Buy milk #2026-12-21
- [ ] Do sometime far in the future #2027-10-08
- [ ] Do today #2026-12-23
- [ ] Read **Meditations** by Marcus Aurelius #someday
- [ ] Check out "The Queen's Gambit" on [[Netflix]]
* [ ] Pick up groceries
1. [ ] Make a holiday playlist
- [x] Return library books
```

### Organise your tasks

| List | What appears here |
| --- | --- |
| **Today** | Tasks due today or overdue, oldest due date first. |
| **Scheduled** | Tasks with a future due date, earliest first. |
| **Inbox** | Tasks without a due date or `#someday` tag. |
| **Someday/Maybe** | Tasks tagged `#someday`, even if they also contain a due date. |

Use the star, calendar, inbox and archive icons at the top of the view to switch lists.

By default, add a date as a tag in `#yyyy-MM-dd` format (for example `#2027-01-08`). To reschedule a task, edit its date tag in the source note. To move it to Someday/Maybe, add `#someday`. Remove that tag to return it to the appropriate dated list or Inbox.

Markdown checkboxes in unordered lists (`-`, `*`, `+`) and ordered lists (such as `1.`) are supported, including nested lists and blockquotes. Completed tasks (`[x]` or `[X]`) are hidden from the lists. Tasks inside fenced code blocks and Obsidian comments are ignored.

### Choose which notes contribute tasks

Open **Settings → Vault Todos → Task sources**. Start typing a vault path and select a note or folder from the suggestions. Add a templates or archive folder under **Exclude files or folders** to skip it, or add your task note under **Include files or folders** to limit the lists to that note. Folder selections also cover subfolders.

With no includes, Vault Todos collects tasks from the whole vault. Exclusions take precedence. Select the **×** next to a path to remove its rule. Rules match the paths shown in settings, so update a rule if you move or rename the note or folder it targets.

### Daily Notes

When you use Obsidian's Daily Notes core plugin, an undated task in a daily note inherits the date of that note. An explicit date tag overrides the daily note date, and `#someday` takes precedence over both.

### Complete or edit a task

Click the checkbox in the Todo view to mark a task complete in its original note and remove it from the list. Use the open-file icon beside a task to open its source note and edit its description or due date. To restore a completed task, uncheck it in the original note.

## Settings

Open **Settings → Vault Todos** to customise the plugin.

| Setting | Default | Description |
| --- | --- | --- |
| Date tag format | `#%date%` | How a due date is written in a task. Include the `%date%` placeholder. For example, `due:%date%` recognises `due:2027-01-08` with the default date format. |
| Date format | `yyyy-MM-dd` | The format used to recognise and display task dates. Uses [Luxon format tokens](https://moment.github.io/luxon/#/formatting?id=table-of-tokens). |
| Open files in a new leaf | Enabled | Open source notes in a new tab when a note is already open. Disable to open the source note in the current tab. |

Changing the date format or date tag format also changes how existing tasks are recognised. Update existing date tags to match the new format if needed.

## Themes

Vault Todos adapts to your selected Obsidian theme, including its fonts, text and background colours, accent colour and checkbox styling. Due-date badges use the theme’s colours to distinguish overdue, current and future tasks. The view follows light and dark mode automatically.

| Theme | Light | Dark |
| --- | --- | --- |
| Wasp | <img src="assets/themes/wasp-light.png" alt="Wasp light mode" width="240"> | <img src="assets/themes/wasp-dark.png" alt="Wasp dark mode" width="240"> |
| AnuPpuccin | <img src="assets/themes/anuppuccin-light.png" alt="AnuPpuccin light mode" width="240"> | <img src="assets/themes/anuppuccin-dark.png" alt="AnuPpuccin dark mode" width="240"> |
| Blue Topaz | <img src="assets/themes/blue-topaz-light.png" alt="Blue Topaz light mode" width="240"> | <img src="assets/themes/blue-topaz-dark.png" alt="Blue Topaz dark mode" width="240"> |
| Things | <img src="assets/themes/things-light.png" alt="Things light mode" width="240"> | <img src="assets/themes/things-dark.png" alt="Things dark mode" width="240"> |
| ITS Theme | <img src="assets/themes/its-theme-light.png" alt="ITS Theme light mode" width="240"> | <img src="assets/themes/its-theme-dark.png" alt="ITS Theme dark mode" width="240"> |
| Border | <img src="assets/themes/border-light.png" alt="Border light mode" width="240"> | <img src="assets/themes/border-dark.png" alt="Border dark mode" width="240"> |
| GitHub Theme | <img src="assets/themes/github-theme-light.png" alt="GitHub Theme light mode" width="240"> | <img src="assets/themes/github-theme-dark.png" alt="GitHub Theme dark mode" width="240"> |
| Catppuccin | <img src="assets/themes/catppuccin-light.png" alt="Catppuccin light mode" width="240"> | <img src="assets/themes/catppuccin-dark.png" alt="Catppuccin dark mode" width="240"> |

## Roadmap

- [ ] Scroll to the task's line when opening its source note
- [ ] Schedule and reschedule tasks directly from the list view
- [ ] Persist the task index between Obsidian sessions
- [ ] Filter tasks by tags or free-text search

## Feedback and development

Report bugs or suggest improvements in [GitHub Issues](https://github.com/larslockefeer/obsidian-plugin-todo/issues).

If Vault Todos helps you, you can support its development by [buying me a coffee](https://www.buymeacoffee.com/larslockefeer).

[<img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy me a coffee" width="100">](https://www.buymeacoffee.com/larslockefeer)
