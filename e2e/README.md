# Obsidian end-to-end tests

These Gherkin scenarios describe user-visible workflows in plain language and
exercise the actual Obsidian desktop UI. Each run opens a disposable test vault,
installs this plugin, and launches Obsidian under a virtual display.

Run locally with Node 22:

```sh
yarn install
yarn build
yarn test:e2e
```

The local machine needs the Linux desktop libraries used by Obsidian, Xvfb, and
herbstluftwm. GitHub Actions installs the window-system tools in the CI job.

Add Markdown fixtures under `e2e/vaults/`, describe behavior in a `.feature`
file under `e2e/features/`, and implement reusable steps in
`e2e/step-definitions/`. Prefer user-visible behavior in scenarios; keep
vault-specific setup in fixture notes instead of relying on a developer's
personal Obsidian vault.

Current scenarios cover category assignment (including overdue, today, future,
and someday tasks), daily-note dates, ordering, completion, opening source
notes, and the documented date-format and new-leaf preferences. Preference
values are set through the plugin API in scenario setup; the rendered task lists
and note changes are still asserted through the running Obsidian app.

The list scenarios also verify that closing and reopening the view retains the
current index without requiring an edit to trigger a refresh. Index unit tests
cover slow/concurrent reads and sync events during startup; the desktop runner
does not measure mobile-device performance.

## Visual regression tests

The visual suite uses the actual plugin in Obsidian 1.16.2 (both the app and
installer are pinned independently of the functional E2E suite). It captures the
TODO panel in default light, default dark, a synthetic custom dark palette
with a teal accent, and six community themes (Minimal, Wasp, Blue Topaz, Things,
Border and Catppuccin), each in light and dark mode. All 15 variants cover the
four lists, loading and empty states, for 90 task-pane snapshots. Four more
snapshots cover the Vault Todos settings in default light and dark mode, before
and after selecting an included folder and an excluded note. Two more cover
the date token help modal in default light and dark mode. The community
theme CSS and manifests are fetched from pinned upstream commits listed in
`e2e/visual-themes.mjs`, cached locally, and installed by the Obsidian test runner.
The suite also checks that every date badge meets a 4.5:1 text contrast ratio.

The approved PNG baselines are tracked in `e2e/snapshots/`. On each run, the
suite compares the current screenshots with those baselines using pixelmatch,
ignoring antialiasing and tolerating up to 0.1% differing pixels. For task-pane snapshots,
the leftmost pixel column is masked because the Obsidian workspace divider’s
focus color varies between runs. Current
screenshots and any pixel diffs are written to `e2e-artifacts/visual/` and
uploaded by CI. A missing baseline, dimension mismatch, contrast failure or
pixel difference over the tolerance fails the test.

For reproducible captures, use Ubuntu 24.04 with the DejaVu Sans font
(`fonts-dejavu-core`), Node 22, and a 1280×1024 virtual display. The scenario fixes
the date, panel dimensions, font and spinner animation. Chromium disables LCD
subpixel antialiasing and font hinting for consistent text rendering. CI uses the same
display setup as the functional tests.

When a snapshot fails its pixel or size comparison, the CI summary lists it
and links to the screenshot artifact. For PRs from branches in this repo,
CI also posts or updates a review comment. The archive includes the current
PNG, its `-baseline.png` image, and its `-diff.png` image when their dimensions
match. To accept an intended change, commit the corresponding replacement
baseline PNGs so GitHub shows the image comparison in **Files changed**.
To reject a change, fix the rendering and leave the baselines as they are.

Run the suite from the repository root:

```sh
yarn build
TZ=UTC xvfb-run -a -s '-screen 0 1280x1024x24' sh -c 'herbstluftwm & yarn test:visual'
```

After an intentional visual change, regenerate the baselines:

```sh
UPDATE_VISUAL_SNAPSHOTS=1 TZ=UTC xvfb-run -a -s '-screen 0 1280x1024x24' sh -c 'herbstluftwm & yarn test:visual'
```

Inspect the changed PNGs before committing them, then rerun the comparison
without the update flag. Review baseline changes in the pull request just as
you would review code changes.
