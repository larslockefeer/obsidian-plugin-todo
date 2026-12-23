import { requireApiVersion, TFile, Vault } from 'obsidian';
import { TodoIndex } from './TodoIndex';
import { TodoItemStatus } from './TodoItem';
import { TodoParser } from './TodoParser';
import { DEFAULT_SETTINGS } from './TodoPluginSettings';
import { DateParser } from '../util/DateParser';

jest.mock('obsidian', () => ({ TFile: class TFile {}, requireApiVersion: jest.fn() }), { virtual: true });
jest.mock('../util/DailyNoteParser');

function setup(initialContents: string, dateTagFormat = DEFAULT_SETTINGS.dateTagFormat, supportsProcess = true) {
  jest.mocked(requireApiVersion).mockReturnValue(supportsProcess);
  let contents = initialContents;
  const file = new TFile();
  const settings = { ...DEFAULT_SETTINGS, dateTagFormat };
  const parser = new TodoParser(new DateParser(settings.dateTagFormat, settings.dateFormat));
  const vault = {
    getAbstractFileByPath: jest.fn(() => file),
    read: jest.fn(async () => contents),
    modify: jest.fn(async (_file: TFile, newContents: string) => {
      contents = newContents;
    }),
    process: supportsProcess
      ? jest.fn(async (_file: TFile, update: (data: string) => string) => {
          contents = update(contents);
          return contents;
        })
      : undefined,
  };
  const index = new TodoIndex(vault as unknown as Vault, settings, jest.fn());

  return {
    index,
    vault,
    tasks: parser.parseTasks('Tasks.md', initialContents),
    getContents: () => contents,
    setContents: (newContents: string) => {
      contents = newContents;
    },
  };
}

test('completing a scheduled task preserves its date, spacing and original Markdown', async () => {
  const original = 'Heading\r\n  * [ ]  **Buy milk** #2026-12-23 #shopping  \r\n- [ ] Another task\r\n';
  const { index, vault, tasks, getContents } = setup(original);
  const [task] = await tasks;

  expect(task.description).not.toContain('#2026-12-23');
  await index.setStatus(task, TodoItemStatus.Done);

  expect(getContents()).toBe(original.replace('[ ]', '[x]'));
  expect(vault.process).toHaveBeenCalledTimes(1);
  expect(vault.modify).not.toHaveBeenCalled();
});

test('custom date-tag formats are preserved', async () => {
  const original = '- [ ] @{2026-12-23} Call [[Alice]]';
  const { index, tasks, getContents } = setup(original, '@{%date%}');
  const [task] = await tasks;

  expect(task.description).toBe('Call [[Alice]]');
  await index.setStatus(task, TodoItemStatus.Done);

  expect(getContents()).toBe('- [x] @{2026-12-23} Call [[Alice]]');
});

test('reopening a task keeps its original date and Markdown', async () => {
  const original = '- [x]  Task #2026-12-23';
  const { index, tasks, getContents } = setup(original);
  const [task] = await tasks;

  await index.setStatus(task, TodoItemStatus.Todo);

  expect(getContents()).toBe('- [ ]  Task #2026-12-23');
});

test('accepts empty checkbox shorthand and preserves the rest of the line', async () => {
  const original = '- []\tTask #2026-12-23  ';
  const { index, tasks, getContents } = setup(original);
  const [task] = await tasks;

  await index.setStatus(task, TodoItemStatus.Done);

  expect(getContents()).toBe('- [x]\tTask #2026-12-23  ');
});

test('a stale task offset does not overwrite a different task', async () => {
  const { index, tasks, getContents, setContents } = setup('- [ ] First task\n- [ ] Second task');
  const [task] = await tasks;
  const edited = '- [ ] New task\n- [ ] First task\n- [ ] Second task';
  setContents(edited);

  await expect(index.setStatus(task, TodoItemStatus.Done)).rejects.toThrow('TODO has changed since indexing.');
  expect(getContents()).toBe(edited);
});

test('a stale task description does not match the prefix of an edited task', async () => {
  const { index, tasks, getContents, setContents } = setup('- [ ] First task');
  const [task] = await tasks;
  const edited = '- [ ] First task edited';
  setContents(edited);

  await expect(index.setStatus(task, TodoItemStatus.Done)).rejects.toThrow('TODO has changed since indexing.');
  expect(getContents()).toBe(edited);
});

test.each([true, false])('concurrent completions preserve both updates (Vault.process available: %s)', async (supportsProcess) => {
  const original = '- [ ] First task #2026-12-23\n- [ ] Second task #2026-12-24';
  const { index, tasks, getContents } = setup(original, DEFAULT_SETTINGS.dateTagFormat, supportsProcess);
  const [first, second] = await tasks;

  await Promise.all([index.setStatus(first, TodoItemStatus.Done), index.setStatus(second, TodoItemStatus.Done)]);
  await index.setStatus(first, TodoItemStatus.Done);

  expect(getContents()).toBe(original.replace(/\[ \]/g, '[x]'));
});

test('completing a dated task also works on Obsidian versions without Vault.process', async () => {
  const original = '- [ ] Task #2026-12-23';
  const { index, vault, tasks, getContents } = setup(original, DEFAULT_SETTINGS.dateTagFormat, false);
  const [task] = await tasks;

  await index.setStatus(task, TodoItemStatus.Done);

  expect(getContents()).toBe('- [x] Task #2026-12-23');
  expect(vault.modify).toHaveBeenCalledTimes(1);
});

test('completing numbered and plus-bullet tasks preserves their original Markdown and ignores examples', async () => {
  const original = [
    '1. [ ] Numbered #2026-12-23',
    '   + [ ] Nested #2026-12-24',
    '~~~',
    '- [ ] Example',
    '~~~',
    '%%',
    '- [ ] Comment',
    '%%',
  ].join('\r\n');
  const { index, tasks, getContents } = setup(original);
  const items = await tasks;

  expect(items.map((task) => task.description)).toEqual(['Numbered', 'Nested']);
  for (const task of items) {
    await index.setStatus(task, TodoItemStatus.Done);
  }

  expect(getContents()).toBe(original.replace('1. [ ]', '1. [x]').replace('   + [ ]', '   + [x]'));
});
