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
import TodoPlugin from 'main';
import { renderDueDateFormat } from './DueDateFormatSetting';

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
            name: 'Open task notes in a new tab',
            render: (setting) => this.renderOpenFilesInNewLeaf(setting),
          },
        ],
      },
      {
        type: 'group',
        heading: 'Dates and tags',
        items: [
          {
            name: 'Due date format',
            render: (setting) => renderDueDateFormat(this.app, this.plugin, setting),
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

  private renderOpenFilesInNewLeaf(setting: Setting): void {
    setting
      .setName('Open task notes in a new tab')
      .setDesc(
        'When a note is already open, turn this on to open a task’s note in a new tab. Turn it off to open the task’s note in the current tab.',
      )
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.getSettings().openFilesInNewLeaf);
        toggle.onChange(async (openFilesInNewLeaf) => {
          await this.plugin.updateSettings({ ...this.plugin.getSettings(), openFilesInNewLeaf });
        });
      });
  }
}
