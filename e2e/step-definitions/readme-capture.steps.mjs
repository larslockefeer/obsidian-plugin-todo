import { Given, When, Then } from '@wdio/cucumber-framework';
import { browser } from '@wdio/globals';
import { obsidianPage } from 'wdio-obsidian-service';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { PNG } from 'pngjs';

const output = new URL('../../e2e-artifacts/readme/', import.meta.url);

Given('the TODO view is open', async () => {
  await browser.executeObsidian(async ({ app }) => {
    const plugin = app.plugins.plugins['obsidian-plugin-todo'];
    await plugin.initLeaf();
    const leaf = app.workspace.getLeavesOfType('online.larslockefeer.obsidian-plugin-todo')[0];
    await app.workspace.revealLeaf(leaf);
  });
});

Given('the README task examples are loaded', async () => {
  await obsidianPage.setTheme('Minimal');
  await browser.sendCommandAndGetResult('Emulation.setDeviceMetricsOverride', { width: 1618, height: 970, deviceScaleFactor: 2, mobile: false, screenWidth: 1618, screenHeight: 970 });
  await browser.executeObsidian(async ({ app }) => {
    Date.now = () => new Date('2026-12-23T12:00:00Z').getTime();
    document.body.classList.remove('theme-dark');
    document.body.classList.add('theme-light');
    const todo = app.vault.getAbstractFileByPath('TODO.md');
    await app.vault.modify(todo, [
      '# Things to do', '',
      '- [ ] Buy milk #2026-12-21',
      '- [ ] Do sometime far in the future #2027-10-08',
      '- [ ] Do today #2026-12-23',
      '- [ ] Read **Meditations** by Marcus Aurelius #someday',
      `- [ ] Check out "The Queen's Gambit" on [[Netflix]]`,
      '* [ ] Pick up groceries',
      '1. [ ] Make a holiday playlist',
      '- [x] Return library books',
    ].join('\n'));
    const home = app.vault.getAbstractFileByPath('Projects/Home improvements.md');
    await app.vault.modify(home, '- [ ] Fix broken window #2026-12-20');
    const daily = app.vault.getAbstractFileByPath('Daily Notes/2022-02-11.md');
    await app.fileManager.renameFile(daily, 'Daily Notes/2026-12-25.md');
    await app.vault.modify(daily, [
      '- [ ] Do something on the date of this daily note',
      '- [ ] Do something in 2099 #2099-01-01',
      '- [ ] Do something, some day #someday',
    ].join('\n'));
    const leaf = app.workspace.getLeaf(false);
    await leaf.openFile(todo, { state: { mode: 'preview' } });
    app.workspace.setActiveLeaf(leaf);
    const sourceLeaf = app.workspace.getLeaf('split', 'vertical');
    await sourceLeaf.openFile(home, { state: { mode: 'preview' } });
    app.workspace.leftSplit.expand();
    const explorer = app.workspace.getLeavesOfType('file-explorer')[0];
    if (explorer) await app.workspace.revealLeaf(explorer);
    app.workspace.rightSplit.expand();
    app.workspace.leftSplit.setSize?.(216);
    app.workspace.rightSplit.setSize?.(320);
    await app.plugins.plugins['obsidian-plugin-todo'].todoIndex.initialize();
  });
  for (const folder of ['Projects', 'Daily Notes']) {
    const row = await browser.$(`.nav-folder-title[data-path="${folder}"]`);
    if (await row.isExisting()) {
      const collapsed = await row.$('..').getAttribute('class');
      if (collapsed.includes('is-collapsed')) await row.$('.collapse-icon').click();
    }
  }
  await mkdir(output, { recursive: true });
});
When('I open the {string} list', async (name) => {
  const indexes = { Today: 0, Scheduled: 1, Inbox: 2, 'Someday/Maybe': 3 };
  const tabs = await browser.$$('.todo-item-view-toolbar-item');
  await tabs[indexes[name]].click();
});

When('I switch the README to dark mode', async () => {
  await browser.execute(() => {
    document.body.classList.remove('theme-light');
    document.body.classList.add('theme-dark');
  });
});
Then('I capture the README screenshot {string}', async (name) => {
  await browser.$('.todo-item-view-container').waitForDisplayed();
  await browser.$('.markdown-preview-view').waitForDisplayed();
  await browser.execute(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const { data } = await browser.sendCommandAndGetResult('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: true });
  await writeFile(fileURLToPath(new URL(`${name}.png`, output)), Buffer.from(data, 'base64'));
});

Then('I capture the README theme gallery', async () => {
  const themes = ['Wasp', 'AnuPpuccin', 'Blue Topaz', 'Things', 'ITS Theme', 'Border', 'GitHub Theme', 'Catppuccin'];
  for (const theme of themes) {
    await obsidianPage.setTheme(theme);
    // Obsidian loads a community theme stylesheet asynchronously.
    await browser.pause(750);
    for (const mode of ['light', 'dark']) {
      await browser.execute(async (mode) => {
        document.body.classList.toggle('theme-light', mode === 'light');
        document.body.classList.toggle('theme-dark', mode === 'dark');
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, mode);
      const rect = await browser.execute(() => {
        const panel = document.querySelector('.todo-item-view-container').parentElement;
        const { x, y, width } = panel.getBoundingClientRect();
        return { x, y, width, height: 300, dpr: window.devicePixelRatio };
      });
      const { data } = await browser.sendCommandAndGetResult('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: true });
      const screenshot = PNG.sync.read(Buffer.from(data, 'base64'));
      const x = Math.round(rect.x * rect.dpr);
      const y = Math.round(rect.y * rect.dpr);
      const width = Math.min(Math.round(rect.width * rect.dpr), screenshot.width - x);
      const height = Math.round(rect.height * rect.dpr);
      const crop = new PNG({ width, height });
      PNG.bitblt(screenshot, crop, x, y, width, height, 0, 0);
      const name = theme.toLowerCase().replaceAll(' ', '-');
      await writeFile(fileURLToPath(new URL(`theme-${name}-${mode}.png`, output)), PNG.sync.write(crop));
    }
  }
});
