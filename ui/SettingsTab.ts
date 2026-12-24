import {
  AbstractInputSuggest,
  App,
  Notice,
  PluginSettingTab,
  requireApiVersion,
  Setting,
  setIcon,
  TAbstractFile,
  TFile,
  TFolder,
} from 'obsidian';
import { DateTime } from 'luxon';
import TodoPlugin from 'main';
import { DEFAULT_SETTINGS } from '../model/TodoPluginSettings';

type PathSetting = 'includedPaths' | 'excludedPaths';

export class SettingsTab extends PluginSettingTab {
  private plugin: TodoPlugin;

  constructor(app: App, plugin: TodoPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;

    containerEl.empty();

    for (const group of this.getSettingDefinitions()) {
      new Setting(containerEl).setName(group.heading).setHeading();
      for (const item of group.items) {
        item.render(new Setting(containerEl));
      }
    }
  }

  getSettingDefinitions(): {
    type: 'group';
    heading: string;
    items: { name: string; desc?: string; render: (setting: Setting) => void }[];
  }[] {
    const sourcesDescription =
      'Vault Todos scans the whole vault until you add included paths. ' +
      'With includes set, only those paths are scanned. Exclusions always win. Folder rules also apply to subfolders.';
    return [
      {
        type: 'group',
        heading: 'Navigation',
        items: [
          {
            name: 'Open files in a new leaf',
            desc: 'Open the file containing a todo in a new leaf instead of replacing the current file.',
            render: (setting) => this.renderOpenFilesInNewLeaf(setting),
          },
        ],
      },
      {
        type: 'group',
        heading: 'Dates and tags',
        items: [
          {
            name: 'Date tag format',
            desc: 'Format used to mark task due dates. Must include the %date% token.',
            render: (setting) => this.renderDateTagFormat(setting),
          },
          {
            name: 'Date format',
            desc: 'Date format used to recognise due dates. Uses Luxon format tokens.',
            render: (setting) => this.renderDateFormat(setting),
          },
        ],
      },
      {
        type: 'group',
        heading: 'Task sources',
        items: [
          {
            name: '',
            desc: sourcesDescription,
            render: (setting) => {
              setting.setDesc(sourcesDescription);
            },
          },
          {
            name: 'Include files or folders',
            render: (setting) => this.renderPathSetting(setting, 'includedPaths', 'Include files or folders'),
          },
          {
            name: 'Exclude files or folders',
            render: (setting) => this.renderPathSetting(setting, 'excludedPaths', 'Exclude files or folders'),
          },
        ],
      },
    ];
  }

  private renderPathSetting(setting: Setting, key: PathSetting, name: string): void {
    setting.setName(name).setClass('vault-todos-path-setting');
    const list = setting.settingEl.createEl('ul', { cls: 'vault-todos-path-list' });
    list.setAttribute('aria-label', name);

    setting.addText(({ inputEl }) => {
      inputEl.setAttribute('aria-label', name);
      inputEl.placeholder = 'Search vault paths';
      inputEl.autocomplete = 'off';

      const savePaths = (paths: string[]) => {
        void this.plugin.updateSettings({ ...this.plugin.getSettings(), [key]: paths }).catch((error: unknown) => {
          console.error('[obsidian-plugin-todo] Failed to save task sources', error);
          new Notice('Could not save your task sources.');
        });
        renderPaths();
      };

      const renderPaths = () => {
        const paths = this.plugin.getSettings()[key];
        list.empty();
        list.hidden = paths.length === 0;
        for (const path of paths) {
          const row = list.createEl('li');
          row.createSpan({ text: path });
          const remove = row.createEl('button', {
            cls: 'clickable-icon',
            attr: { type: 'button', 'aria-label': `Remove ${path}` },
          });
          setIcon(remove, 'x');
          remove.addEventListener('click', () => {
            savePaths(this.plugin.getSettings()[key].filter((selected) => selected !== path));
            inputEl.focus();
          });
        }
      };

      const selectPath = (file: TAbstractFile) => {
        const paths = this.plugin.getSettings()[key];
        if (!paths.includes(file.path)) savePaths([...paths, file.path]);
        inputEl.value = '';
      };

      const suggestions = (query: string) => {
        const needle = query.trim().toLowerCase();
        if (!needle) return [];
        const selected = this.plugin.getSettings()[key];
        return this.app.vault
          .getAllLoadedFiles()
          .filter(
            (file) =>
              !selected.includes(file.path) &&
              file.path.toLowerCase().includes(needle) &&
              (file instanceof TFolder || (file instanceof TFile && file.extension === 'md')),
          )
          .sort((first, second) => first.path.localeCompare(second.path))
          .slice(0, 30);
      };

      if (requireApiVersion('1.5.7')) {
        const picker = new (class extends AbstractInputSuggest<TAbstractFile> {
          getSuggestions(query: string): TAbstractFile[] {
            return suggestions(query);
          }

          renderSuggestion(file: TAbstractFile, el: HTMLElement): void {
            el.createDiv({ text: file.path });
            el.createDiv({ cls: 'suggestion-note', text: file instanceof TFolder ? 'Folder' : 'Note' });
          }
        })(this.app, inputEl);
        picker.onSelect((file) => {
          selectPath(file);
          picker.close();
        });
      } else {
        // Use native autocomplete on Obsidian versions before the suggestion API.
        const options = setting.controlEl.createEl('datalist', { attr: { id: `vault-todos-${key}` } });
        inputEl.setAttribute('list', options.id);
        inputEl.addEventListener('input', () => {
          options.empty();
          for (const file of suggestions(inputEl.value)) {
            options.createEl('option', { attr: { value: file.path } });
          }
        });
        inputEl.addEventListener('change', () => {
          const selected = suggestions(inputEl.value).find((file) => file.path === inputEl.value);
          if (selected) selectPath(selected);
        });
      }

      renderPaths();
    });
  }

  private renderDateTagFormat(setting: Setting): void {
    const currentSettings = this.plugin.getSettings();
    setting
      .setName('Date tag format')
      .setDesc(this.dateTagFormatDescription())
      .addText((text) =>
        text.setPlaceholder(currentSettings.dateTagFormat).onChange(async (dateTagFormat) => {
          if (dateTagFormat.length === 0) {
            dateTagFormat = DEFAULT_SETTINGS.dateTagFormat;
          }

          if (!this.validateDateTag(dateTagFormat)) {
            setting.descEl.empty();
            setting.setDesc(this.dateTagFormatDescription('Date tag must include %date% token.'));
            return;
          }

          setting.descEl.empty();
          setting.setDesc(this.dateTagFormatDescription());

          await this.plugin.updateSettings({ ...this.plugin.getSettings(), dateTagFormat });
        }),
      );
  }

  private renderDateFormat(setting: Setting): void {
    const currentSettings = this.plugin.getSettings();
    setting
      .setName('Date format')
      .setDesc(this.dateFormatDescription())
      .addText((text) =>
        text.setPlaceholder(currentSettings.dateFormat).onChange(async (dateFormat) => {
          if (dateFormat.length === 0) {
            dateFormat = DEFAULT_SETTINGS.dateFormat;
          }

          if (!this.validateDateFormat(dateFormat)) {
            setting.descEl.empty();
            setting.setDesc(this.dateTagFormatDescription('Invalid date format.'));
            return;
          }

          setting.descEl.empty();
          setting.setDesc(this.dateFormatDescription());

          await this.plugin.updateSettings({ ...this.plugin.getSettings(), dateFormat });
        }),
      );
  }

  private renderOpenFilesInNewLeaf(setting: Setting): void {
    setting
      .setName('Open files in a new leaf')
      .setDesc(
        'If enabled, when opening the file containing a todo that file will open in a new leaf. If disabled, it will replace the file that you currently have open.',
      )
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.getSettings().openFilesInNewLeaf);
        toggle.onChange(async (openFilesInNewLeaf) => {
          await this.plugin.updateSettings({ ...this.plugin.getSettings(), openFilesInNewLeaf });
        });
      });
  }

  private dateTagFormatDescription(error?: string): DocumentFragment {
    const el = createFragment();
    el.appendText('The format in which the due date is included in the task description.');
    el.createEl('br');
    el.appendText('Must include the %date% token.');
    el.createEl('br');
    el.appendText("To configure the format of the date, see 'Date format'.");
    if (error != null) {
      el.createEl('br');
      el.appendText(`Error: ${error}`);
    }
    return el;
  }

  private dateFormatDescription(error?: string): DocumentFragment {
    const el = createFragment();
    el.appendText('Dates in this format will be recognised as due dates.');
    el.createEl('br');
    el.createEl('a', {
      href: 'https://moment.github.io/luxon/#/formatting?id=table-of-tokens',
      text: 'See the documentation for supported tokens.',
      attr: { target: '_blank' },
    });

    if (error != null) {
      el.createEl('br');
      el.appendText(`Error: ${error}`);
    }
    return el;
  }

  private validateDateTag(dateTag: string): boolean {
    if (dateTag.length === 0) {
      return true;
    }
    return dateTag.includes('%date%');
  }

  private validateDateFormat(dateFormat: string): boolean {
    if (dateFormat.length === 0) {
      return true;
    }
    const expected = DateTime.fromISO('2020-05-25');
    const formatted = expected.toFormat(dateFormat);
    const parsed = DateTime.fromFormat(formatted, dateFormat);
    return parsed.hasSame(expected, 'day') && parsed.hasSame(expected, 'month') && parsed.hasSame(expected, 'year');
  }
}
