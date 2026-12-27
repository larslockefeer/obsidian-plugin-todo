import { App, MarkdownView, Plugin, PluginManifest, TFile, WorkspaceLeaf } from 'obsidian';
import { VIEW_TYPE_TODO } from './constants';
import { TodoItemView, TodoItemViewProps } from './ui/TodoItemView';
import { TodoItem, TodoItemStatus } from './model/TodoItem';
import { TodoIndex } from './model/TodoIndex';
import { TodoPluginSettings, DEFAULT_SETTINGS } from './model/TodoPluginSettings';
import { SettingsTab } from './ui/SettingsTab';
import { DateFormatter } from 'util/DateFormatter';
import { DateTime } from 'luxon';

export default class TodoPlugin extends Plugin {
  private dateFormatter: DateFormatter;
  private todoIndex: TodoIndex;

  private pluginSettings: TodoPluginSettings;
  private settingsWrite = Promise.resolve();

  constructor(app: App, manifest: PluginManifest) {
    super(app, manifest);
    this.todoIndex = new TodoIndex(this.app.vault, DEFAULT_SETTINGS, (todos: TodoItem[]) => this.tick(todos));
  }

  onload(): void {
    void this.loadPlugin().catch((error: unknown) => {
      console.error('[obsidian-plugin-todo] Failed to load plugin', error);
    });
  }

  private async loadPlugin(): Promise<void> {
    const loadedData: unknown = await this.loadData();
    const savedSettings =
      typeof loadedData === 'object' && loadedData !== null ? (loadedData as Partial<TodoPluginSettings>) : {};
    this.pluginSettings = { ...DEFAULT_SETTINGS, ...savedSettings };
    this.dateFormatter = new DateFormatter(this.pluginSettings.dateFormat);
    this.todoIndex.setSettings(this.pluginSettings);
    this.addSettingTab(new SettingsTab(this.app, this));

    this.registerView(VIEW_TYPE_TODO, (leaf: WorkspaceLeaf) => {
      const todos = this.todoIndex.getTodos();
      const props = {
        todos: todos,
        isIndexing: this.todoIndex.isIndexing(),
        formatDate: (date: DateTime) => {
          return this.dateFormatter.formatDate(date);
        },
        openTodo: (todo: TodoItem) => {
          void this.openTodo(todo).catch((error: unknown) => {
            console.error(`[obsidian-plugin-todo] Failed to open ${todo.sourceFilePath}`, error);
          });
        },
        toggleTodo: (todo: TodoItem, newStatus: TodoItemStatus) => {
          void this.todoIndex.setStatus(todo, newStatus).catch((error: unknown) => {
            console.error('[obsidian-plugin-todo] Failed to update TODO status', error);
          });
        },
      };
      return new TodoItemView(leaf, props);
    });

    this.app.workspace.onLayoutReady(() => {
      void this.initializeView().catch((error: unknown) => {
        console.error('[obsidian-plugin-todo] Failed to initialize TODO view', error);
      });
    });
  }

  private async openTodo(todo: TodoItem): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(todo.sourceFilePath);
    if (!(file instanceof TFile)) {
      return;
    }

    const workspace = this.app.workspace;
    const leaf = workspace.getLeaf(this.pluginSettings.openFilesInNewLeaf && !!workspace.getActiveFile());
    await leaf.openFile(file);

    const view = leaf.view;
    if (!(view instanceof MarkdownView) || !todo.sourceText) {
      return;
    }

    // The indexed offset is in the original Markdown, which can have CRLF line endings.
    const contents = await this.app.vault.cachedRead(file);
    const linesBeforeTask = contents.slice(0, todo.startIndex).split(/\r\n|[\r\n]/);
    const position = { line: linesBeforeTask.length - 1, ch: linesBeforeTask[linesBeforeTask.length - 1].length };
    if (
      leaf.view !== view ||
      view.file !== file ||
      view.editor.getLine(position.line)?.slice(position.ch) !== todo.sourceText
    ) {
      return;
    }

    if (view.getMode() === 'preview') {
      view.previewMode.applyScroll(position.line);
    } else {
      view.editor.setCursor(position);
      view.editor.scrollIntoView({ from: position, to: position }, true);
    }
  }

  private async initializeView(): Promise<void> {
    await Promise.all([this.initLeaf(), this.triggerIndex()]);
  }

  onunload(): void {
    this.todoIndex.dispose();
    this.app.workspace.getLeavesOfType(VIEW_TYPE_TODO).forEach((leaf) => leaf.detach());
  }

  async initLeaf(): Promise<void> {
    if (this.app.workspace.getLeavesOfType(VIEW_TYPE_TODO).length) {
      return;
    }
    await this.app.workspace.getRightLeaf(false).setViewState({
      type: VIEW_TYPE_TODO,
    });
  }

  getSettings(): TodoPluginSettings {
    return this.pluginSettings;
  }

  async updateSettings(settings: TodoPluginSettings): Promise<void> {
    this.pluginSettings = settings;
    this.dateFormatter = new DateFormatter(this.pluginSettings.dateFormat);
    this.todoIndex.setSettings(settings);
    const write = this.settingsWrite.then(() => this.saveData(settings));
    this.settingsWrite = write.catch((): void => undefined);
    await write;
  }

  private async triggerIndex(): Promise<void> {
    await this.todoIndex.initialize();
  }

  tick(todos: TodoItem[]): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_TODO)) {
      if (leaf.view instanceof TodoItemView) {
        leaf.view.setProps((currentProps: TodoItemViewProps) => ({
          ...currentProps,
          todos,
          isIndexing: this.todoIndex.isIndexing(),
        }));
      }
    }
  }
}
