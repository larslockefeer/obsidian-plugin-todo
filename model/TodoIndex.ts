import { EventRef, requireApiVersion, TAbstractFile, TFile, Vault } from 'obsidian';
import { TodoItem, TodoItemStatus } from '../model/TodoItem';
import { TodoPluginSettings } from '../model/TodoPluginSettings';
import { DateParser } from '../util/DateParser';
import { TodoParser } from '../model/TodoParser';

const READ_CONCURRENCY = 8;
const NOTIFY_INTERVAL_MS = 100;

function matchesPath(path: string, rules: string[]): boolean {
  return rules.some((rule) => path === rule || path.startsWith(`${rule}/`));
}

function samePaths(previous: string[], current: string[]): boolean {
  return previous.length === current.length && previous.every((path, index) => path === current[index]);
}

export class TodoIndex {
  private todos = new Map<string, TodoItem[]>();
  private settings: TodoPluginSettings;
  private parser: TodoParser;
  private eventRefs: EventRef[] = [];
  private revisions = new Map<string, number>();
  private generation = 0;
  private indexing = true;
  private disposed = false;
  private notifyTimer: number | undefined;
  private legacyStatusUpdate = Promise.resolve();

  constructor(
    private vault: Vault,
    settings: TodoPluginSettings,
    private listener: (todos: TodoItem[]) => void,
  ) {
    this.settings = { ...settings };
    this.parser = this.createParser();
  }

  getTodos(): TodoItem[] {
    return ([] as TodoItem[]).concat(...Array.from(this.todos.values()));
  }

  isIndexing(): boolean {
    return this.indexing;
  }

  async initialize(): Promise<void> {
    if (this.disposed) return;
    const generation = ++this.generation;
    this.indexing = true;
    // Subscribe before reading: mobile sync and edits can arrive during the scan.
    this.registerEventHandlers();
    const files = this.vault
      .getMarkdownFiles()
      .filter((file) => this.shouldIndex(file.path))
      .map((file) => ({
        file,
        path: file.path,
        revision: this.revisions.get(file.path) ?? 0,
      }));
    const paths = new Set(files.map(({ path }) => path));
    for (const path of this.todos.keys()) {
      if (!paths.has(path)) this.todos.delete(path);
    }
    this.invokeListener();

    // Bound memory / I/O pressure, but don't serialize every mobile file read.
    // Yield between batches even when cachedRead resolves immediately.
    for (let start = 0; start < files.length; start += READ_CONCURRENCY) {
      if (this.disposed || generation !== this.generation) return;
      await Promise.all(
        files.slice(start, start + READ_CONCURRENCY).flatMap(({ file, path, revision }) => {
          if (file.path !== path || (this.revisions.get(path) ?? 0) !== revision) return [];
          return [this.indexFile(file)];
        }),
      );
      if (start + READ_CONCURRENCY < files.length) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
    }
    if (this.disposed || generation !== this.generation) return;
    this.indexing = false;
    this.invokeListener();
  }

  dispose(): void {
    this.disposed = true;
    this.generation++;
    this.eventRefs.forEach((ref) => this.vault.offref(ref));
    this.eventRefs = [];
    this.cancelNotification();
  }

  async setStatus(todo: TodoItem, newStatus: TodoItemStatus): Promise<void> {
    const file = this.vault.getAbstractFileByPath(todo.sourceFilePath);
    if (!(file instanceof TFile)) {
      return;
    }

    const sourceText = todo.sourceText;
    const marker = sourceText?.match(/^\[(?:[xX]|\s)?\]/)?.[0];
    if (!sourceText || !marker) {
      throw new Error('Cannot update TODO without its original Markdown.');
    }

    const newMarker = `[${newStatus === TodoItemStatus.Done ? 'x' : ' '}]`;
    const updatedSourceText = newMarker + sourceText.slice(marker.length);
    const matchesTask = (contents: string, text: string): boolean => {
      const end = todo.startIndex + text.length;
      return (
        contents.startsWith(text, todo.startIndex) &&
        (end === contents.length || /[\r\n\u2028\u2029]/.test(contents.charAt(end)))
      );
    };
    const update = (contents: string): string => {
      if (matchesTask(contents, updatedSourceText)) {
        return contents; // The requested change has already been applied.
      }
      if (!matchesTask(contents, sourceText)) {
        throw new Error('TODO has changed since indexing.');
      }
      // Only replace the checkbox token. The description shown in the view is derived text.
      return contents.slice(0, todo.startIndex) + newMarker + contents.slice(todo.startIndex + marker.length);
    };

    // Vault.process is atomic and available since Obsidian 1.1. Older supported versions need read/modify.
    if (requireApiVersion('1.1.0')) {
      await this.vault.process(file, update);
    } else {
      // Serialize this plugin's writes on older versions to avoid lost updates between its own actions.
      const pending = this.legacyStatusUpdate.then(async () => {
        const contents = await this.vault.read(file);
        const newContents = update(contents);
        if (newContents !== contents) {
          await this.vault.modify(file, newContents);
        }
      });
      this.legacyStatusUpdate = pending.catch((): void => undefined);
      await pending;
    }
  }

  setSettings(settings: TodoPluginSettings): void {
    const oldSettings = this.settings;
    this.settings = { ...settings };
    this.parser = this.createParser();
    if (
      this.eventRefs.length &&
      (oldSettings.dateFormat !== settings.dateFormat ||
        oldSettings.dateTagFormat !== settings.dateTagFormat ||
        !samePaths(oldSettings.includedPaths, settings.includedPaths) ||
        !samePaths(oldSettings.excludedPaths, settings.excludedPaths))
    ) {
      void this.initialize().catch((error: unknown) => {
        console.error('[obsidian-plugin-todo] Failed to reindex tasks', error);
      });
    }
  }

  private createParser(): TodoParser {
    return new TodoParser(new DateParser(this.settings.dateTagFormat, this.settings.dateFormat));
  }

  private shouldIndex(path: string): boolean {
    const { includedPaths, excludedPaths } = this.settings;
    return !matchesPath(path, excludedPaths) && (!includedPaths.length || matchesPath(path, includedPaths));
  }

  private indexAbstractFile(file: TAbstractFile): void {
    if (file instanceof TFile && file.extension === 'md' && this.shouldIndex(file.path)) void this.indexFile(file);
  }

  private async indexFile(file: TFile): Promise<void> {
    const path = file.path;
    const generation = this.generation;
    const revision = (this.revisions.get(path) ?? 0) + 1;
    this.revisions.set(path, revision);
    const parser = this.parser;
    try {
      const contents = await this.vault.cachedRead(file);
      if (this.disposed || generation !== this.generation || this.revisions.get(path) !== revision) return;
      // Completed tasks need no date parsing or TodoItem allocation in the index.
      const todos = await parser.parseTasks(path, contents, true);
      if (this.disposed || generation !== this.generation || this.revisions.get(path) !== revision) return;
      if (todos.length) this.todos.set(path, todos);
      else this.todos.delete(path);
      this.scheduleNotification();
    } catch (error) {
      // One unreadable note must not prevent the rest of the vault from loading.
      console.warn(`[obsidian-plugin-todo] Failed to index ${path}`, error);
    }
  }

  private clearIndex(path: string): void {
    // Include descendants when a folder is deleted or renamed.
    for (const key of new Set([...this.revisions.keys(), ...this.todos.keys(), path])) {
      if (key === path || key.startsWith(`${path}/`)) {
        this.revisions.set(key, (this.revisions.get(key) ?? 0) + 1);
        this.todos.delete(key);
      }
    }
    this.scheduleNotification();
  }

  private registerEventHandlers(): void {
    if (this.eventRefs.length) return;
    this.eventRefs.push(
      this.vault.on('create', (file) => this.indexAbstractFile(file)),
      this.vault.on('modify', (file) => this.indexAbstractFile(file)),
      this.vault.on('delete', (file) => this.clearIndex(file.path)),
      this.vault.on('rename', (file, oldPath) => {
        this.clearIndex(oldPath);
        if (file instanceof TFile) this.indexAbstractFile(file);
        else {
          for (const child of this.vault.getMarkdownFiles()) {
            if (child.path.startsWith(`${file.path}/`)) this.indexAbstractFile(child);
          }
        }
      }),
    );
  }

  private scheduleNotification(): void {
    if (this.disposed || this.notifyTimer !== undefined) return;
    this.notifyTimer = window.setTimeout(() => this.invokeListener(), NOTIFY_INTERVAL_MS);
  }

  private cancelNotification(): void {
    if (this.notifyTimer !== undefined) window.clearTimeout(this.notifyTimer);
    this.notifyTimer = undefined;
  }

  private invokeListener(): void {
    this.cancelNotification();
    if (!this.disposed) this.listener(this.getTodos());
  }
}
