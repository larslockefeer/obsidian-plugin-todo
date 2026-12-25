import { DateTime } from 'luxon';
import { App, AbstractInputSuggest, ButtonComponent, Modal, Notice, requireApiVersion, Setting } from 'obsidian';
import type TodoPlugin from 'main';
import { DEFAULT_SETTINGS } from '../model/TodoPluginSettings';
import { DateParser } from '../util/DateParser';

const tokens = [
  ['D', 'Short localized date'],
  ['DD', 'Localized date with abbreviated month'],
  ['DDD', 'Localized date with full month'],
  ['DDDD', 'Localized date with weekday'],
  ['yyyy', 'Four-digit year'],
  ['yy', 'Two-digit year'],
  ['MM', 'Two-digit month'],
  ['M', 'Month number'],
  ['MMM', 'Abbreviated month name'],
  ['MMMM', 'Full month name'],
  ['LL', 'Two-digit standalone month'],
  ['L', 'Standalone month number'],
  ['LLL', 'Abbreviated standalone month name'],
  ['LLLL', 'Full standalone month name'],
  ['dd', 'Two-digit day'],
  ['d', 'Day of the month'],
  ['ooo', 'Three-digit day of the year'],
  ['o', 'Day of the year'],
  ['kkkk', 'Four-digit ISO week year'],
  ['kk', 'Two-digit ISO week year'],
  ['WW', 'Two-digit ISO week'],
  ['W', 'ISO week number'],
  ['c', 'ISO day of the week'],
] as const;

type Token = typeof tokens[number];

const validationDates = [DateTime.fromISO('2026-04-09'), DateTime.fromISO('2031-11-23')];

export function renderDueDateFormat(app: App, plugin: TodoPlugin, setting: Setting): void {
  setting
    .setName('Due date format')
    .setDesc('Set how a due date appears in a task. Add any text that goes before or after the date.')
    .setClass('vault-todos-date-setting');

  const { dateFormat, dateTagFormat } = plugin.getSettings();
  const marker = dateTagFormat.indexOf(DateParser.DateToken);
  const fields = setting.controlEl.createDiv({ cls: 'vault-todos-date-fields' });

  const addField = (name: string, value: string) => {
    const label = fields.createEl('label');
    label.createSpan({ text: name });
    return label.createEl('input', { type: 'text', value, attr: { autocomplete: 'off', spellcheck: 'false' } });
  };

  const prefix = addField('Before date', dateTagFormat.slice(0, marker));
  const pattern = addField('Date pattern', dateFormat);
  const suffix = addField('After date', dateTagFormat.slice(marker + DateParser.DateToken.length));

  const footer = setting.controlEl.createDiv({ cls: 'vault-todos-date-footer' });
  const result = footer.createEl('output', { attr: { 'aria-live': 'polite' } });
  const actions = footer.createDiv({ cls: 'vault-todos-date-actions' });
  new ButtonComponent(actions).setButtonText('Date tokens').onClick(() => openTokenHelp(app));
  const save = new ButtonComponent(actions).setButtonText('Save');
  let saving = false;
  let savedFormat = { dateFormat, dateTagFormat };

  const validate = () => {
    const dateFormat = pattern.value;
    const dateTagFormat = prefix.value + DateParser.DateToken + suffix.value;
    if (prefix.value.includes(DateParser.DateToken)) return undefined;

    try {
      const parser = new DateParser(dateTagFormat, dateFormat);
      const valid = validationDates.every((date) => {
        const example = prefix.value + date.toFormat(dateFormat) + suffix.value;
        return parser.parseDate(example)?.hasSame(date, 'day') && parser.removeDate(example) === '';
      });
      if (valid) return { dateFormat, dateTagFormat, formatted: DateTime.local().toFormat(dateFormat) };
    } catch {
      return undefined;
    }
  };

  const refresh = () => {
    const next = validate();
    save.buttonEl.disabled =
      saving ||
      !next ||
      (next.dateFormat === savedFormat.dateFormat && next.dateTagFormat === savedFormat.dateTagFormat);
    pattern.setAttribute('aria-invalid', String(!next));
    result.empty();
    if (!next) {
      result.setText(
        prefix.value.includes(DateParser.DateToken)
          ? 'Remove %date% from the text before the date.'
          : 'Enter a pattern with a year, month and day, or an equivalent full date.',
      );
      return;
    }
    result.appendText('Example ');
    const example = result.createEl('code');
    example.appendText(prefix.value);
    example.createSpan({ cls: 'vault-todos-date-example', text: next.formatted });
    example.appendText(suffix.value);
  };

  for (const field of [prefix, pattern, suffix]) field.addEventListener('input', refresh);
  save.onClick(async () => {
    const next = validate();
    if (!next || saving) return;
    saving = true;
    refresh();
    try {
      await plugin.updateSettings({
        ...plugin.getSettings(),
        dateFormat: next.dateFormat,
        dateTagFormat: next.dateTagFormat,
      });
      savedFormat = next;
    } catch (error) {
      console.error('[obsidian-plugin-todo] Failed to save due date format', error);
      new Notice('Could not save your due date format.');
    } finally {
      saving = false;
      refresh();
    }
  });

  addTokenSuggestions(app, pattern);
  refresh();
}

function openTokenHelp(app: App): void {
  const exampleDate = DateTime.local();
  const modal = new Modal(app);
  modal.titleEl.setText('Date format tokens');
  modal.contentEl.createEl('p', {
    text:
      'Date tokens are case-sensitive. Combine them to specify a complete date. Add separators like - or / between tokens.',
  });
  const example = modal.contentEl.createEl('p');
  const defaultPattern = DEFAULT_SETTINGS.dateFormat;
  example.createEl('code', { text: defaultPattern });
  example.appendText(' → ');
  example.createEl('code', { text: exampleDate.toFormat(defaultPattern) });

  const table = modal.contentEl.createEl('table', { cls: 'vault-todos-date-token-table' });
  const headings = table.createEl('thead').createEl('tr');
  for (const heading of ['Token', 'Meaning', 'Example'])
    headings.createEl('th', { text: heading, attr: { scope: 'col' } });

  const rows = table.createEl('tbody');
  for (const [token, meaning] of tokens) {
    const row = rows.createEl('tr');
    row.createEl('td').createEl('code', { text: token });
    row.createEl('td', { text: meaning });
    row.createEl('td', { text: exampleDate.toFormat(token) });
  }

  modal.open();
}

function addTokenSuggestions(app: App, input: HTMLInputElement): void {
  const tokenAtCursor = () => {
    const cursor = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, cursor);
    const typed = before.match(/([A-Za-z])\1*$/)?.[0] ?? '';
    const after = input.value.slice(cursor);
    const remainder = typed ? after.replace(new RegExp(`^${typed[0]}*`), '') : after;
    return { before: before.slice(0, before.length - typed.length), typed, after: remainder };
  };

  if (requireApiVersion('1.5.7')) {
    const suggestions = new (class extends AbstractInputSuggest<Token> {
      getSuggestions(): Token[] {
        const { typed } = tokenAtCursor();
        return tokens.filter(([token]) => token.startsWith(typed));
      }

      renderSuggestion([token, description]: Token, el: HTMLElement): void {
        el.createEl('code', { text: token });
        el.createDiv({ cls: 'suggestion-note', text: description });
      }
    })(app, input);

    suggestions.onSelect(([token]) => {
      const { before, after } = tokenAtCursor();
      input.value = before + token + after;
      const cursor = before.length + token.length;
      input.setSelectionRange(cursor, cursor);
      input.dispatchEvent(new Event('input'));
      suggestions.close();
    });
    return;
  }

  const options = input.parentElement.createEl('datalist', { attr: { id: 'vault-todos-date-tokens' } });
  input.setAttribute('list', options.id);
  input.addEventListener('input', () => {
    const { before, typed, after } = tokenAtCursor();
    options.empty();
    for (const [token, label] of tokens) {
      if (token.startsWith(typed)) options.createEl('option', { attr: { value: before + token + after, label } });
    }
  });
  input.dispatchEvent(new Event('input'));
}
