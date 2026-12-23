import { Given, When, Then } from '@wdio/cucumber-framework';
import { browser } from '@wdio/globals';
import { fileURLToPath } from 'node:url';
import { mkdir } from 'node:fs/promises';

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
  await browser.executeObsidian(async ({ app }) => {
    Date.now = () => new Date('2026-12-23T12:00:00Z').getTime();
    document.body.classList.remove('theme-dark');
    document.body.classList.add('theme-light');
    for (const file of app.vault.getMarkdownFiles()) await app.vault.delete(file);
    const dailyNotes = app.vault.getAbstractFileByPath('Daily Notes');
    if (dailyNotes) await app.vault.delete(dailyNotes);
    if (!app.vault.getAbstractFileByPath('Projects')) await app.vault.createFolder('Projects');
    const project = await app.vault.create('Projects/Project Atlas.md', [
      'Plan the next quarterly release and coordinate the team.', '',
      '## This week', '',
      '- [ ] Review **project** plan #2026-12-23',
      '- [ ] Send meeting notes #2026-12-23',
      '- [x] Confirm meeting time', '',
      '## Upcoming', '',
      '- [ ] Prepare quarterly review #2027-01-15',
      '- [ ] Reply to the project email', '',
      '## Ideas', '',
      '- [ ] Explore a team reading list #someday',
    ].join('\n'));
    await app.vault.create('Projects/Personal.md', [
      '# Personal', '',
      '- [ ] Submit expense report #2026-12-21',
      '- [ ] Renew library membership #2026-12-29',
      '- [ ] Book train tickets #2027-01-08',
      '- [ ] Pick up a parcel',
      '- [ ] Update reading list',
      '- [ ] Learn to play the piano #someday',
      '- [ ] Plan a cycling holiday #someday',
    ].join('\n'));
    await app.vault.create('Home.md', '# Home\n\n- [[Projects/Project Atlas]]\n- [[Projects/Personal]]');
    const leaf = app.workspace.getLeaf(false);
    await leaf.openFile(project, { state: { mode: 'preview' } });
    app.workspace.leftSplit.expand();
    const explorer = app.workspace.getLeavesOfType('file-explorer')[0];
    if (explorer) await app.workspace.revealLeaf(explorer);
    app.workspace.rightSplit.expand();
    app.workspace.leftSplit.setSize?.(216);
    app.workspace.rightSplit.setSize?.(320);
    await app.plugins.plugins['obsidian-plugin-todo'].todoIndex.initialize();
  });
  const projectFolder = await browser.$('.nav-folder-title[data-path="Projects"] .collapse-icon');
  if (await projectFolder.isExisting()) await projectFolder.click();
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
  await browser.saveScreenshot(fileURLToPath(new URL(`${name}.png`, output)));
});
