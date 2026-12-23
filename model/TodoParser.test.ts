import { TodoItemStatus } from './TodoItem';
import { TodoParser } from './TodoParser';
import { DateParser } from '../util/DateParser';
import { DateTime } from 'luxon';

jest.mock('../util/DailyNoteParser');

const dateParser = new DateParser(`#${DateParser.DateToken}`, 'yyyy-MM-dd');
const todoParser = new TodoParser(dateParser);

test('parsing an outstanding todo', async () => {
  const contents = `- [ ] This is something that needs doing`;
  const todos = await todoParser.parseTasks('/', contents);
  const todo = todos[0];
  expect(todo.startIndex).toEqual(2);
  expect(todo.length).toEqual(38);
  expect(todo.sourceFilePath).toEqual('/');
  expect(todo.status).toEqual(TodoItemStatus.Todo);
  expect(todo.description).toEqual('This is something that needs doing');
  expect(todo.actionDate).toBeUndefined();
  expect(todo.isSomedayMaybeNote).toEqual(false);
});

test('parsing a completed todo', async () => {
  const contents = `- [x] This is something that has been completed`;
  const todos = await todoParser.parseTasks('/', contents);
  const todo = todos[0];
  expect(todo.startIndex).toEqual(2);
  expect(todo.length).toEqual(45);
  expect(todo.sourceFilePath).toEqual('/');
  expect(todo.status).toEqual(TodoItemStatus.Done);
  expect(todo.description).toEqual('This is something that has been completed');
  expect(todo.actionDate).toBeUndefined();
  expect(todo.isSomedayMaybeNote).toEqual(false);
});

test('parsing an outstanding todo with a specific action date', async () => {
  const contents = `- [ ] This is something that needs doing #2021-02-16`;
  const todos = await todoParser.parseTasks('/', contents);
  const todo = todos[0];
  expect(todo.startIndex).toEqual(2);
  expect(todo.length).toEqual(50);
  expect(todo.sourceFilePath).toEqual('/');
  expect(todo.status).toEqual(TodoItemStatus.Todo);
  expect(todo.description).toEqual('This is something that needs doing');
  expect(todo.actionDate.day).toEqual(16);
  expect(todo.actionDate.month).toEqual(2);
  expect(todo.actionDate.year).toEqual(2021);
  expect(todo.isSomedayMaybeNote).toEqual(false);
});

test('parsing an outstanding someday/maybe todo', async () => {
  const contents = `- [ ] This is something that needs doing #someday`;
  const todos = await todoParser.parseTasks('/', contents);
  const todo = todos[0];
  expect(todo.startIndex).toEqual(2);
  expect(todo.length).toEqual(47);
  expect(todo.sourceFilePath).toEqual('/');
  expect(todo.status).toEqual(TodoItemStatus.Todo);
  expect(todo.description).toEqual('This is something that needs doing #someday');
  expect(todo.actionDate).toBeUndefined();
  expect(todo.isSomedayMaybeNote).toEqual(true);
});

test('parsing a todo in a daily notes file', async () => {
  const contents = `- [ ] This is something that needs doing today`;
  const todos = await todoParser.parseTasks('/Daily Notes/today.md', contents);
  const todo = todos[0];
  expect(todo.actionDate.day).toEqual(DateTime.now().day);
  expect(todo.actionDate.month).toEqual(DateTime.now().month);
  expect(todo.actionDate.year).toEqual(DateTime.now().year);
});

test('parsing a todo in a daily notes file with a due date', async () => {
  const contents = `- [ ] This is something that needs doing #2022-04-01`;
  const todos = await todoParser.parseTasks('/Daily Notes/today.md', contents);
  const todo = todos[0];
  expect(todo.actionDate.day).toEqual(1);
  expect(todo.actionDate.month).toEqual(4);
  expect(todo.actionDate.year).toEqual(2022);
});

test('parsing a todo in a daily notes file tagged as someday/maybe', async () => {
  const contents = `- [ ] This is something that needs doing #someday`;
  const todos = await todoParser.parseTasks('/Daily Notes/today.md', contents);
  const todo = todos[0];
  expect(todo.actionDate).toBeUndefined();
  expect(todo.isSomedayMaybeNote).toEqual(true);
});

test('parsing an outstanding todo with a specific action date and a someday/maybe tag', async () => {
  const contents = `- [ ] This is something that needs doing #2021-02-16 #someday`;
  const todos = await todoParser.parseTasks('/', contents);
  const todo = todos[0];
  expect(todo.status).toEqual(TodoItemStatus.Todo);
  expect(todo.actionDate).toBeUndefined();
  expect(todo.isSomedayMaybeNote).toEqual(true);
});

test('parsing numbered, plus-bullet, nested and blockquoted tasks preserves their source offsets', async () => {
  const contents = [
    'Some unrelated prose',
    '12. [ ] numbered task #2026-12-24',
    '  3) [x] completed nested task',
    '    +  [ ] nested bullet',
    '\t* [X] completed bullet',
    '> - [ ] quoted task',
    '- [ ]',
  ].join('\r\n');

  const todos = await todoParser.parseTasks('/', contents);
  expect(todos.map((todo) => todo.description)).toEqual([
    'numbered task',
    'completed nested task',
    'nested bullet',
    'completed bullet',
    'quoted task',
    '',
  ]);
  expect(todos.map((todo) => todo.status)).toEqual([
    TodoItemStatus.Todo,
    TodoItemStatus.Done,
    TodoItemStatus.Todo,
    TodoItemStatus.Done,
    TodoItemStatus.Todo,
    TodoItemStatus.Todo,
  ]);
  expect(todos[0].actionDate?.toISODate()).toBe('2026-12-24');
  expect(todos.map((todo) => contents.slice(todo.startIndex, todo.startIndex + todo.length))).toEqual([
    '[ ] numbered task #2026-12-24',
    '[x] completed nested task',
    '[ ] nested bullet',
    '[X] completed bullet',
    '[ ] quoted task',
    '[ ]',
  ]);
});

test('ignoring fenced code blocks with different delimiters and lengths', async () => {
  const contents = [
    '- [ ] before',
    '````markdown',
    '- [ ] inside backtick fence',
    '```',
    '1. [ ] still inside fence',
    '~~~~',
    '%%',
    '````',
    '+ [ ] between',
    '  ~~~markdown',
    '  + [ ] inside tilde fence',
    '  ~~~~',
    '- ```markdown',
    '  - [ ] inside list fence',
    '  ```',
    '> ```',
    '> - [ ] inside quoted fence',
    '> ```',
    '- [ ] after',
  ].join('\n');

  const todos = await todoParser.parseTasks('/', contents);
  expect(todos.map((todo) => todo.description)).toEqual(['before', 'between', 'after']);
  expect(contents.slice(todos[2].startIndex, todos[2].startIndex + todos[2].length)).toBe('[ ] after');
});

test('an unclosed fenced block in a blockquote ends when the quote ends', async () => {
  const contents = '> ```\n> - [ ] hidden\n\n- [ ] visible';
  const todos = await todoParser.parseTasks('/', contents);
  expect(todos.map((todo) => todo.description)).toEqual(['visible']);
});

test('an unclosed fenced block in a list ends when the list item ends', async () => {
  const contents = [
    '- ```',
    '  - [ ] hidden',
    '- [ ] sibling task',
    '  - nested item',
    '    ~~~',
    '    - [ ] hidden nested task',
    '  - [ ] visible nested task',
    '- [ ] final task',
  ].join('\n');

  const todos = await todoParser.parseTasks('/', contents);
  expect(todos.map((todo) => todo.description)).toEqual(['sibling task', 'visible nested task', 'final task']);
});

test('ignoring Obsidian comments without confusing them with fenced code or escaped delimiters', async () => {
  const contents = [
    '- [ ] before %% inline comment %%',
    '%% - [ ] hidden inline %%',
    '%%',
    '- [ ] hidden multiline',
    '```',
    '1. [ ] hidden numbered task',
    '%%',
    '- [ ] after comment',
    '- [ ] document `%%` and \\%% syntax',
    'Paragraph - [ ] not a list item',
    '- [ ] final task',
  ].join('\n');

  const todos = await todoParser.parseTasks('/', contents);
  expect(todos.map((todo) => todo.description)).toEqual([
    'before %% inline comment %%',
    'after comment',
    'document `%%` and \\%% syntax',
    'final task',
  ]);
  expect(contents.slice(todos[3].startIndex, todos[3].startIndex + todos[3].length)).toBe('[ ] final task');
});

test.each([
  ['+ [ ] plus bullet', '[ ] plus bullet'],
  ['23. [ ] numbered bullet', '[ ] numbered bullet'],
  ['23) [X] completed numbered bullet', '[X] completed numbered bullet'],
  ['> - [] empty checkbox', '[] empty checkbox'],
  ['- [\t] tab checkbox', '[\t] tab checkbox'],
])('the candidate scan finds a note containing only %s', async (line, source) => {
  const contents = 'Plain prose with [[links]].\r\n' + line;
  const todos = await todoParser.parseTasks('/', contents);
  expect(todos).toHaveLength(1);
  expect(contents.slice(todos[0].startIndex, todos[0].startIndex + todos[0].length)).toBe(source);
});

test('the plain-note and contextual scans preserve the same task ranges and descriptions', async () => {
  const plain = 'Prose\r- [ ] First\n> + [ ] Second\r\n  12) [x] Third';
  const prefix = '%% Comment %%\r\n';
  const normal = await todoParser.parseTasks('/', plain);
  const contextual = await todoParser.parseTasks('/', prefix + plain);

  expect(normal).toHaveLength(3);
  expect(contextual.map((task) => ({ ...task, startIndex: task.startIndex - prefix.length }))).toEqual(
    normal.map((task) => ({ ...task })),
  );
});

test('indexing skips completed tasks before parsing dates and preserves source offsets', async () => {
  const parser = new DateParser('#%date%', 'yyyy-MM-dd');
  const parseDate = jest.spyOn(parser, 'parseDate');
  const contents = '- [x] Completed #2021-02-16\n1. [X] Completed numbered #2021-02-16\n+ [ ] Outstanding #2021-02-17';
  const tasks = await new TodoParser(parser).parseTasks('Tasks.md', contents, true);
  expect(tasks).toHaveLength(1);
  expect(tasks[0].description).toBe('Outstanding');
  expect(tasks[0].startIndex).toBe(contents.indexOf('[ ]'));
  expect(parseDate).toHaveBeenCalledTimes(1);
  expect(parseDate).toHaveBeenCalledWith('Outstanding #2021-02-17');
});
