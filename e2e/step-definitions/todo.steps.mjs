import { After, Before, Given, Then, When } from '@wdio/cucumber-framework';
import { browser, expect } from '@wdio/globals';
import { obsidianPage } from 'wdio-obsidian-service';

const viewType = 'online.larslockefeer.obsidian-plugin-todo';
const pluginId = 'obsidian-plugin-todo';
let vaultWindow;
const listIndexes = {
  Today: 0,
  Scheduled: 1,
  Inbox: 2,
  'Someday/Maybe': 3,
};

Before(async () => {
  vaultWindow = await browser.getWindowHandle();
  await obsidianPage.resetVault();
  await browser.executeObsidian(
    async ({ app }, id, type) => {
      app.workspace.getLeavesOfType('markdown').forEach((leaf) => leaf.detach());
      const plugin = app.plugins.plugins[id];
      await plugin.updateSettings({
        dateFormat: 'yyyy-MM-dd',
        dateTagFormat: '#%date%',
        openFilesInNewLeaf: true,
        includedPaths: [],
        excludedPaths: [],
      });
      app.workspace.getLeavesOfType(type).forEach((leaf) => app.workspace.revealLeaf(leaf));
    },
    pluginId,
    viewType,
  );
});

After(async () => {
  await closeVaultTodosSettings();
  await browser.executeObsidian(() => window.restoreSettingsExampleClock?.());
  await finishPausedReindex();
});

Given('the settings example date is {string}', async (date) => {
  await browser.executeObsidian((_context, date) => {
    const originalNow = Date.now;
    const timestamp = new Date(`${date}T12:00:00`).getTime();
    Date.now = () => timestamp;
    window.restoreSettingsExampleClock = () => {
      Date.now = originalNow;
      delete window.restoreSettingsExampleClock;
    };
  }, date);
});

Given('all tasks in my vault are complete', async () => {
  await browser.executeObsidian(async ({ app }, id) => {
    for (const file of app.vault.getMarkdownFiles()) {
      const contents = await app.vault.read(file);
      const completed = contents.replace(/([-*] )\[[ \t]?\](?=\s)/g, '$1[x]');
      if (completed !== contents) await app.vault.modify(file, completed);
    }
    await app.plugins.plugins[id].todoIndex.initialize();
  }, pluginId);
});

When('a vault reindex is paused', async () => {
  await browser.executeObsidian(async ({ app }, id) => {
    const index = app.plugins.plugins[id].todoIndex;
    const cachedRead = app.vault.cachedRead;
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    app.vault.cachedRead = async (file) => {
      if (file.path === 'Tasks.md') await gate;
      return cachedRead.call(app.vault, file);
    };
    const indexing = index.initialize();
    window.finishTodoTestReindex = async () => {
      app.vault.cachedRead = cachedRead;
      release();
      await indexing;
      delete window.finishTodoTestReindex;
    };
  }, pluginId);
});

When('the vault reindex finishes', finishPausedReindex);

async function finishPausedReindex() {
  await browser.executeObsidian(async () => {
    await window.finishTodoTestReindex?.();
  });
}

Then('I should see the loading state without tasks', async () => {
  await expect(browser.$('.todo-item-view-status-title')).toHaveText('Loading tasks…');
  await expect(browser.$('.todo-item-view-spinner')).toBeDisplayed();
  await expect(browser.$('.todo-item-view-item')).not.toExist();
});

Then('the loading state should be gone', async () => {
  await expect(browser.$('.todo-item-view-spinner')).not.toExist();
});

Then('I should see the empty state {string}', async (message) => {
  await expect(browser.$('.todo-item-view-status-title')).toHaveText(message);
  await expect(browser.$('.todo-item-view-status-icon svg')).toBeDisplayed();
  await expect(browser.$('.todo-item-view-spinner')).not.toExist();
  await expect(browser.$('.todo-item-view-item')).not.toExist();
});

Given('the TODO view is open', async () => {
  await browser.executeObsidian(({ app }, type) => {
    const leaf = app.workspace.getLeavesOfType(type)[0];
    if (leaf) app.workspace.revealLeaf(leaf);
  }, viewType);
  await browser.waitUntil(async () => (await browser.$$('.todo-item-view-toolbar-item')).length === 4);
});

Given('my vault has a task called {string} due today', async (description) => {
  await browser.executeObsidian(async ({ app }, taskDescription) => {
    const date = new Date();
    const today = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
    await app.vault.create('Due Today.md', `- [ ] ${taskDescription} #${today}`);
  }, description);
});

Given('the date display format is {string}', async (dateFormat) => {
  await updatePluginSettings({ dateFormat });
});

Given('the date tag format is {string}', async (dateTagFormat) => {
  await updatePluginSettings({ dateTagFormat });
});

Given('opening files in a new leaf is disabled', async () => {
  await updatePluginSettings({ openFilesInNewLeaf: false });
});

Given('another note is open', async () => {
  await browser.executeObsidian(async ({ app }) => {
    const file = app.vault.getAbstractFileByPath('Home.md');
    if (file) await app.workspace.getLeaf(true).openFile(file);
  });
});

Given('a note contains two identical tasks far apart', async () => {
  await browser.executeObsidian(async ({ app }) => {
    const task = '- [ ] Duplicate navigation task';
    const paragraphs = Array.from({ length: 100 }, (_, index) => `## Section ${index + 1}`);
    await app.vault.create('Duplicate tasks.md', ['# Tasks', task, ...paragraphs, task].join('\r\n'));
  });
});

Given('{string} is open in reading view', async (filePath) => {
  await browser.executeObsidian(async ({ app }, path) => {
    const file = app.vault.getAbstractFileByPath(path);
    await app.workspace.getLeaf(true).openFile(file, { state: { mode: 'preview' } });
  }, filePath);
});

When('I open the {string} list', async (listName) => {
  const index = listIndexes[listName];
  if (index === undefined) throw new Error(`Unknown TODO list: ${listName}`);
  await (await browser.$$('.todo-item-view-toolbar-item'))[index].click();
});

When('I mark {string} as complete', async (description) => {
  const row = await waitForTask(description);
  await row.$('input[type="checkbox"]').click();
});

When('I open the source note for {string}', async (description) => {
  const row = await waitForTask(description);
  await row.$('.todo-item-view-item-link').click();
});

When('I open the source note for the second {string}', async (description) => {
  await browser.waitUntil(async () => (await taskTexts()).filter((text) => text.includes(description)).length === 2);
  const rows = await browser.$$('.todo-item-view-item');
  const matches = [];
  for (const row of rows) {
    if ((await row.getText()).includes(description)) matches.push(row);
  }
  await matches[1].$('.todo-item-view-item-link').click();
});

Then('the cursor should be at the checkbox on line {int} of {string}', async (line, filePath) => {
  await browser.waitUntil(async () =>
    browser.executeObsidian(({ app }, path, targetLine) => {
      const view = app.workspace.getLeavesOfType('markdown').find((leaf) => leaf.view.file?.path === path)?.view;
      const cursor = view?.editor?.getCursor();
      return cursor?.line === targetLine - 1 && view.editor.getLine(cursor.line).slice(cursor.ch).startsWith('[ ]');
    }, filePath, line),
  );
});

Then('the second task should be visible in reading view', async () => {
  await browser.waitUntil(async () =>
    browser.executeObsidian(({ app }) => {
      const view = app.workspace.getLeavesOfType('markdown').find(
        (leaf) => leaf.view.file?.path === 'Duplicate tasks.md',
      )?.view;
      if (view?.getMode() !== 'preview' || view.previewMode.getScroll() < 50) return false;
      const preview = view.contentEl.querySelector('.markdown-preview-view');
      const viewport = preview.getBoundingClientRect();
      return Array.from(preview.querySelectorAll('li.task-list-item')).some((item) => {
        const bounds = item.getBoundingClientRect();
        return item.textContent.includes('Duplicate navigation task') &&
          bounds.top >= viewport.top && bounds.bottom <= viewport.bottom;
      });
    }),
  );
});

Then('I should see {string}', async (description) => {
  const row = await waitForTask(description);
  await expect(row).toHaveText(expect.stringContaining(description));
});

Then('I should not see {string}', async (description) => {
  await browser.waitUntil(async () => !(await taskTexts()).some((text) => text.includes(description)), {
    timeout: 10000,
    timeoutMsg: `Expected "${description}" not to appear in the selected TODO list`,
  });
});

Then("the due date for {string} should be today's date", async (description) => {
  const row = await waitForTask(description);
  const date = await row.$('.due-date').getText();
  const today = await browser.execute(() => {
    const date = new Date();
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
  });
  await expect(date).toBe(today);
});

Then('the due date for {string} should be {string}', async (description, expectedDate) => {
  const row = await waitForTask(description);
  await expect(row.$('.due-date')).toHaveText(expectedDate);
});

Then('the tasks should appear in this order:', async (table) => {
  const expected = table.raw().map(([description]) => description);
  await browser.waitUntil(async () => {
    const actual = await taskTexts();
    return expected.every((description) => actual.some((text) => text.includes(description)));
  });
  const actual = await taskTexts();
  const actualOrder = expected.map((description) => actual.findIndex((text) => text.includes(description)));
  await expect(actualOrder).toEqual([...actualOrder].sort((a, b) => a - b));
});

Then('{string} should contain the completed task {string}', async (filePath, description) => {
  await browser.waitUntil(async () => {
    const contents = await browser.executeObsidian(async ({ app }, path) => {
      const file = app.vault.getAbstractFileByPath(path);
      return file ? app.vault.read(file) : '';
    }, filePath);
    return contents.includes(`- [x] ${description}`);
  });
});

Then('the active note should be {string}', async (filePath) => {
  const activeFile = await browser.executeObsidian(({ app }) => app.workspace.getActiveFile()?.path);
  await expect(activeFile).toBe(filePath);
});

Then('both {string} and {string} should remain open', async (firstPath, secondPath) => {
  const openMarkdownFiles = await browser.executeObsidian(({ app }) =>
    app.workspace
      .getLeavesOfType('markdown')
      .map((leaf) => leaf.view.file?.path)
      .filter(Boolean),
  );
  await expect(openMarkdownFiles).toContain(firstPath);
  await expect(openMarkdownFiles).toContain(secondPath);
});

Then('{string} should not remain open', async (filePath) => {
  const openMarkdownFiles = await browser.executeObsidian(({ app }) =>
    app.workspace
      .getLeavesOfType('markdown')
      .map((leaf) => leaf.view.file?.path)
      .filter(Boolean),
  );
  await expect(openMarkdownFiles).not.toContain(filePath);
});

async function findTask(description) {
  const rows = await browser.$$('.todo-item-view-item');
  for (const row of rows) {
    if ((await row.getText()).includes(description)) return row;
  }
  return undefined;
}

async function taskTexts() {
  return browser.execute(() =>
    Array.from(document.querySelectorAll('.todo-item-view-item'), (row) => row.innerText),
  );
}

async function updatePluginSettings(changes) {
  await browser.executeObsidian(
    async ({ app }, id, updatedSettings) => {
      const plugin = app.plugins.plugins[id];
      await plugin.updateSettings({ ...plugin.getSettings(), ...updatedSettings });
    },
    pluginId,
    changes,
  );
}

async function waitForTask(description) {
  await browser.waitUntil(async () => Boolean(await findTask(description)), {
    timeout: 10000,
    timeoutMsg: `Expected "${description}" to appear in the selected TODO list`,
  });
  return findTask(description);
}

When('I close and reopen the TODO view', async () => {
  await browser.executeObsidian(
    async ({ app }, id, type) => {
      app.workspace.getLeavesOfType(type).forEach((leaf) => leaf.detach());
      await app.plugins.plugins[id].initLeaf();
      const leaf = app.workspace.getLeavesOfType(type)[0];
      await app.workspace.revealLeaf(leaf);
    },
    pluginId,
    viewType,
  );
  await browser.waitUntil(async () => (await browser.$$('.todo-item-view-toolbar-item')).length === 4);
});

When('I click the description link in {string}', async (description) => {
  const row = await waitForTask(description);
  await row.$('.todo-item-view-item-description a').click();
});

Given('{string} contains an inbox task called {string}', async (path, description) => {
  await browser.executeObsidian(async ({ app }, path, description) => {
    const parts = path.split('/');
    parts.pop();
    let folder = '';
    for (const part of parts) {
      folder = folder ? `${folder}/${part}` : part;
      if (!app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
    }
    await app.vault.create(path, `- [ ] ${description}`);
  }, path, description);
});

When('I open Vault Todos settings', async () => {
  const headings = await browser.executeObsidian(({ app }, id) => {
    const tab = app.setting.openTabById(id);
    return Array.from(tab.containerEl.querySelectorAll('.setting-item-heading .setting-item-name'), (el) => el.textContent);
  }, pluginId);
  await expect(headings).toEqual(['Navigation', 'Dates and tags', 'Task sources']);

  // Recent desktop Obsidian opens settings in a separate window.
  await browser.waitUntil(async () => {
    for (const handle of await browser.getWindowHandles()) {
      await browser.switchToWindow(handle);
      if (await browser.$('input[aria-label="Include files or folders"]').isExisting()) return true;
    }
    return false;
  });
});

When('I close Vault Todos settings', closeVaultTodosSettings);

async function closeVaultTodosSettings() {
  await browser.switchToWindow(vaultWindow);
  await browser.executeObsidian(({ app }) => app.setting.close());
}

When('I select {string} in {string} with the keyboard', async (path, setting) => {
  const input = browser.$(`input[aria-label="${setting}"]`);
  await input.setValue(path);
  await expect(browser.$(`//*[contains(@class, "suggestion-item")]/div[text()="${path}"]`)).toBeDisplayed();
  // Obsidian highlights the first suggestion by default.
  await browser.keys('Enter');
});

Then('{string} should be listed under {string}', async (path, setting) => {
  await expect(browser.$(`ul[aria-label="${setting}"] button[aria-label="Remove ${path}"]`)).toBeDisplayed();
});

Then('{string} should not be suggested again in {string}', async (path, setting) => {
  const input = browser.$(`input[aria-label="${setting}"]`);
  await input.setValue(path);
  await expect(browser.$(`//*[contains(@class, "suggestion-item")]/div[text()="${path}"]`)).not.toExist();
});

When('I remove {string} from {string}', async (path, setting) => {
  await browser.$(`ul[aria-label="${setting}"] button[aria-label="Remove ${path}"]`).click();
});

When('I rename the vault folder {string} to {string}', async (oldPath, newPath) => {
  await browser.executeObsidian(async ({ app }, oldPath, newPath) => {
    await app.vault.rename(app.vault.getAbstractFileByPath(oldPath), newPath);
  }, oldPath, newPath);
});

When('I enter the date pattern {string}', async (pattern) => {
  await browser.$('#vault-todos-date-pattern').setValue(pattern);
});

When('I complete the date token {string}', async (token) => {
  await expect(browser.$(`//*[contains(@class, "suggestion-item")]/code[text()="${token}"]`)).toBeDisplayed();
  await browser.keys('Enter');
});

Then('the due date example should be {string}', async (example) => {
  await expect(browser.$('.vault-todos-date-footer output code')).toHaveText(example);
});

Then('the due date format cannot be saved', async () => {
  await expect(browser.$('.vault-todos-date-setting .vault-todos-date-footer button')).not.toBeEnabled();
});

When('I save the due date format', async () => {
  await browser.$('.vault-todos-date-setting .vault-todos-date-footer button').click();
});

When('I open the date pattern editor', async () => {
  await browser.$('button[aria-label="Edit date pattern"]').click();
  await browser.waitUntil(async () => {
    for (const handle of await browser.getWindowHandles()) {
      await browser.switchToWindow(handle);
      if (await browser.$('.vault-todos-date-token-table').isDisplayed()) return true;
    }
    return false;
  });
});

Then('the reference should show {string} as {string} with example {string}', async (token, meaning, example) => {
  const row = browser.$(`//table[contains(@class, "vault-todos-date-token-table")]//tr[td/code="${token}"]`);
  await expect(row.$('td:nth-child(2)')).toHaveText(meaning);
  await expect(row.$('td:nth-child(3)')).toHaveText(example);
});

When('I enter {string} in the date pattern editor', async (pattern) => {
  await browser.$('.vault-todos-date-modal-pattern input').setValue(pattern);
});

Then('the date pattern editor should preview {string}', async (example) => {
  await expect(browser.$('.modal:has(.vault-todos-date-modal-pattern) output code')).toHaveText(example);
});

When('I save the date pattern from the editor', async () => {
  const modal = browser.$('.modal:has(.vault-todos-date-modal-pattern)');
  await modal.$('button.mod-cta').click();
  await expect(modal).not.toBeDisplayed();
  await browser.waitUntil(async () => {
    for (const handle of await browser.getWindowHandles()) {
      await browser.switchToWindow(handle);
      if (await browser.$('#vault-todos-date-pattern').isDisplayed()) return true;
    }
    return false;
  });
});

Then('the date pattern field should be {string}', async (pattern) => {
  await expect(browser.$('#vault-todos-date-pattern')).toHaveValue(pattern);
});
