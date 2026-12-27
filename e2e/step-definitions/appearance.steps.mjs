import { After, Given, Then } from '@wdio/cucumber-framework';
import { browser, expect } from '@wdio/globals';
import { obsidianPage } from 'wdio-obsidian-service';
import process from 'node:process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

const baselineDir = new URL('../snapshots/', import.meta.url);
const artifactDir = new URL('../../e2e-artifacts/visual/', import.meta.url);
const update = process.env.UPDATE_VISUAL_SNAPSHOTS === '1';

let theme;

Given('the visual test uses the {string} theme in {string} mode', async (name, mode) => {
  theme = name === 'default' ? mode : `${name.toLowerCase().replaceAll(' ', '-')}-${mode}`;
  await obsidianPage.setTheme(name === 'default' || name === 'custom' ? 'default' : name);
  await browser.executeObsidian(async ({ app }, name, mode) => {
    const body = document.body;
    const originalClass = body.className;
    const originalNow = Date.now;
    window.restoreTodoAppearance = () => {
      body.className = originalClass;
      Date.now = originalNow;
      delete window.restoreTodoAppearance;
    };
    body.classList.toggle('theme-light', mode === 'light');
    body.classList.toggle('theme-dark', mode === 'dark');
    body.classList.add('todo-visual-theme');
    body.classList.toggle('todo-visual-custom-theme', name === 'custom');
    Date.now = () => new Date('2025-03-15T12:00:00Z').getTime();
    await app.vault.create('Visual tasks.md', '- [ ] Review **project** plan #2025-03-15');
    await app.plugins.plugins['obsidian-plugin-todo'].todoIndex.initialize();
    const view = document.querySelector('.todo-item-view-container');
    const parent = view.parentElement;
    parent.classList.add('todo-visual-panel');
    const style = document.createElement('style');
    style.textContent = `
      body.todo-visual-theme {
        --font-interface: "DejaVu Sans", sans-serif;
        --font-text: "DejaVu Sans", sans-serif;
      }
      .todo-visual-panel {
        width: 280px !important;
        height: 440px !important;
        min-height: 440px !important;
        max-height: 440px !important;
        flex: none !important;
      }
      .todo-item-view-spinner::before { animation: none !important; }
      body.todo-visual-custom-theme {
        --background-primary: #202b32;
        --background-secondary: #35444e;
        --text-normal: #eaf3f8;
        --text-muted: #a8bdca;
        --text-accent: #60d6c6;
        --background-modifier-border: #607785;
        --color-red: #ff8787;
        --color-orange: #f4bb75;
        --color-green: #80d9a1;
      }
    `;
    document.head.append(style);
    const restore = window.restoreTodoAppearance;
    window.restoreTodoAppearance = () => {
      parent.classList.remove('todo-visual-panel');
      style.remove();
      restore();
    };
  }, name, mode);
});

After(async () => {
  if (!theme) return;
  await browser.execute(() => window.restoreTodoAppearance?.());
  await obsidianPage.setTheme('default');
  theme = undefined;
});

Then('the {string} view should match its visual snapshot', async (state) => {
  const name = `${theme}-${state}.png`;
  const view = await browser.$('.todo-item-view-container');
  await view.waitForDisplayed();
  // Some themes briefly move the sidebar as they apply their workspace layout.
  await browser.waitUntil(() => browser.execute(async () => {
    const panel = document.querySelector('.todo-visual-panel');
    const before = panel.getBoundingClientRect();
    for (let frame = 0; frame < 4; frame++) {
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
      const after = panel.getBoundingClientRect();
      if (before.x !== after.x || before.y !== after.y || before.width !== after.width || before.height !== after.height) {
        return false;
      }
    }
    return before.left >= 0 && before.top >= 0 && before.right <= window.innerWidth && before.bottom <= window.innerHeight;
  }), { timeoutMsg: 'The task panel must be fully visible and stable before capturing it' });
  const snapshot = await captureSnapshot(await view.$('..'), name);
  const iconOffsets = await browser.execute(() =>
    [...document.querySelectorAll('.todo-item-view-item')].map((row) => {
      const rowBounds = row.getBoundingClientRect();
      const iconBounds = row.querySelector('.todo-item-view-item-link svg').getBoundingClientRect();
      const rowCenter = rowBounds.top + rowBounds.height / 2;
      const iconCenter = iconBounds.top + iconBounds.height / 2;
      return Math.abs(rowCenter - iconCenter);
    }),
  );
  for (const offset of iconOffsets) await expect(offset).toBeLessThanOrEqual(1);
  const contrastRatios = await browser.execute(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const luminance = (color) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const channels = Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3)).map((value) => {
        const channel = Number(value) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    return [...document.querySelectorAll('.todo-item-view-item .due-date')].map((badge) => {
      const style = window.getComputedStyle(badge);
      const foreground = luminance(style.color);
      const background = luminance(style.backgroundColor);
      return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    });
  });
  const expectedBadgeCounts = { today: 3, scheduled: 2, inbox: 0, someday: 0, loading: 0, empty: 0 };
  await expect(contrastRatios).toHaveLength(expectedBadgeCounts[state]);
  for (const ratio of contrastRatios) await expect(ratio).toBeGreaterThanOrEqual(4.5);
  if (theme === 'custom-dark') {
    const iconColors = await browser.execute(() => {
      const active = document.querySelector('.todo-item-view-toolbar-item.active svg');
      const inactive = document.querySelector('.todo-item-view-toolbar-item:not(.active) svg');
      return [window.getComputedStyle(active).fill, window.getComputedStyle(inactive).fill];
    });
    await expect(iconColors).toEqual(['rgb(96, 214, 198)', 'rgb(168, 189, 202)']);
  }
  await compareSnapshot(snapshot, { maskDivider: true });
});

Then('the {string} settings pane should match its {string} visual snapshot', async (state, mode) => {
  // The desktop settings window opens too short to show all groups in one image.
  await browser.sendCommand('Emulation.setDeviceMetricsOverride', {
    width: 1024,
    height: 1024,
    deviceScaleFactor: 1,
    mobile: false,
  });
  try {
    await browser.execute((mode) => {
      document.body.classList.toggle('theme-light', mode === 'light');
      document.body.classList.toggle('theme-dark', mode === 'dark');
      const settings = document.querySelector('input[aria-label="Include files or folders"]')
        .closest('.setting-group').parentElement;
      settings.classList.add('todo-visual-settings');
      if (!document.getElementById('todo-visual-settings-style')) {
        const style = document.createElement('style');
        style.id = 'todo-visual-settings-style';
        style.textContent = `
          .todo-visual-settings {
            --font-interface: "DejaVu Sans", sans-serif;
            --font-text: "DejaVu Sans", sans-serif;
          }
        `;
        document.head.append(style);
      }
      document.activeElement?.blur();
    }, mode);

    await browser.waitUntil(() =>
      browser.execute(() => {
        const settings = document.querySelector('.todo-visual-settings');
        return settings.scrollHeight <= settings.clientHeight;
      }),
      { timeoutMsg: 'The settings groups must fit in the snapshot' },
    );
    const snapshot = await captureSnapshot(await browser.$('.todo-visual-settings'), `settings-${mode}-${state}.png`);
    await compareSnapshot(snapshot);
  } finally {
    await browser.sendCommand('Emulation.clearDeviceMetricsOverride', {});
  }
});

Then('the date token reference should match its {string} visual snapshot', async (mode) => {
  await browser.sendCommand('Emulation.setDeviceMetricsOverride', {
    width: 1024,
    height: 1360,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const originalTheme = await browser.execute((mode) => {
    const originalTheme = document.body.className;
    document.body.classList.toggle('theme-light', mode === 'light');
    document.body.classList.toggle('theme-dark', mode === 'dark');
    const style = document.createElement('style');
    style.id = 'todo-visual-date-token-style';
    style.textContent = `
      .modal:has(.vault-todos-date-token-table) {
        --font-interface: "DejaVu Sans", sans-serif;
        --font-text: "DejaVu Sans", sans-serif;
        --font-monospace: "DejaVu Sans Mono", monospace;
      }
    `;
    document.head.append(style);
    document.activeElement?.blur();
    return originalTheme;
  }, mode);
  try {
    const modal = browser.$('.modal:has(.vault-todos-date-token-table)');
    await browser.waitUntil(
      () => browser.execute(() => {
        const modal = document.querySelector('.modal:has(.vault-todos-date-token-table)');
        return modal.scrollHeight <= modal.clientHeight;
      }),
      { timeoutMsg: 'All date tokens must fit in the modal snapshot' },
    );
    const snapshot = await captureSnapshot(modal, `settings-${mode}-date-tokens.png`);
    await compareSnapshot(snapshot);
  } finally {
    await browser.keys('Escape');
    await browser.execute((className) => {
      document.body.className = className;
      document.getElementById('todo-visual-date-token-style')?.remove();
    }, originalTheme);
    await browser.sendCommand('Emulation.clearDeviceMetricsOverride', {});
  }
});

async function captureSnapshot(element, name) {
  await browser.execute(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
  });
  await mkdir(artifactDir, { recursive: true });
  const actualPath = new URL(name, artifactDir);
  const diffPath = new URL(name.replace('.png', '-diff.png'), artifactDir);
  const reviewBaseline = new URL(name.replace('.png', '-baseline.png'), artifactDir);
  await rm(diffPath, { force: true });
  await rm(reviewBaseline, { force: true });
  await element.saveScreenshot(fileURLToPath(actualPath));
  const actual = PNG.sync.read(await readFile(actualPath));
  return { name, actual, diffPath, reviewBaseline };
}

async function compareSnapshot({ name, actual, diffPath, reviewBaseline }, { maskDivider = false } = {}) {
  const baseline = new URL(name, baselineDir);
  if (update) {
    await mkdir(baselineDir, { recursive: true });
    await writeFile(baseline, PNG.sync.write(actual));
    return;
  }
  const baselineImage = await readFile(baseline);
  const expected = PNG.sync.read(baselineImage);
  if (actual.width !== expected.width || actual.height !== expected.height) {
    await writeFile(reviewBaseline, baselineImage);
  }
  await expect([actual.width, actual.height]).toEqual([expected.width, expected.height]);
  // The leftmost pixel belongs to Obsidian's workspace divider. Its focus
  // color can change independently of the plugin between test runs.
  for (let y = 0; y < actual.height; y++) {
    const offset = y * actual.width * 4;
    expected.data.copy(actual.data, offset, offset, offset + 4);
  }
  const diff = new PNG({ width: actual.width, height: actual.height });
  const different = pixelmatch(expected.data, actual.data, diff.data, actual.width, actual.height, { threshold: 0.1 });
  if (different > 0) {
    await writeFile(diffPath, PNG.sync.write(diff));
  }
  const changedFraction = different / (actual.width * actual.height);
  if (changedFraction > 0.001) {
    await writeFile(reviewBaseline, baselineImage);
  }
  await expect(changedFraction).toBeLessThanOrEqual(0.001);
}
