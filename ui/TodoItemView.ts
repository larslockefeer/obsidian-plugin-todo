import { DateTime } from 'luxon';
import { ItemView, Keymap, MarkdownRenderer, setIcon, WorkspaceLeaf } from 'obsidian';
import { VIEW_TYPE_TODO } from '../constants';
import { TodoItem, TodoItemStatus } from '../model/TodoItem';
import { RenderIcon, Icon } from '../ui/icons';

enum TodoItemViewPane {
  Today,
  Scheduled,
  Inbox,
  Someday,
}

const EMPTY_STATES: Record<TodoItemViewPane, { title: string; description: string }> = {
  [TodoItemViewPane.Today]: {
    title: 'No tasks for today',
    description: 'Tasks due today or overdue appear here.',
  },
  [TodoItemViewPane.Scheduled]: {
    title: 'No scheduled tasks',
    description: 'Tasks with future due dates appear here.',
  },
  [TodoItemViewPane.Inbox]: {
    title: 'Inbox is empty',
    description: 'Undated tasks without #someday appear here.',
  },
  [TodoItemViewPane.Someday]: {
    title: 'No someday tasks',
    description: 'Tasks tagged #someday appear here.',
  },
};

export interface TodoItemViewProps {
  todos: TodoItem[];
  isIndexing?: boolean;
  formatDate: (date: DateTime) => string;
  openFile: (filePath: string) => void;
  toggleTodo: (todo: TodoItem, newStatus: TodoItemStatus) => void;
}

interface TodoItemViewState {
  activePane: TodoItemViewPane;
}

export class TodoItemView extends ItemView {
  private props: TodoItemViewProps;
  private state: TodoItemViewState;

  constructor(leaf: WorkspaceLeaf, props: TodoItemViewProps) {
    super(leaf);
    this.props = props;
    this.state = {
      activePane: TodoItemViewPane.Today,
    };
  }

  getViewType(): string {
    return VIEW_TYPE_TODO;
  }

  getDisplayText(): string {
    return 'Todo';
  }

  getIcon(): string {
    return 'checkmark';
  }

  onOpen(): Promise<void> {
    this.render();
    return Promise.resolve();
  }

  onClose(): Promise<void> {
    return Promise.resolve();
  }

  public setProps(setter: (currentProps: TodoItemViewProps) => TodoItemViewProps): void {
    const wasIndexing = this.props.isIndexing;
    this.props = setter(this.props);
    // Keep the spinner and live region intact while index batches arrive.
    if (wasIndexing && this.props.isIndexing) return;
    this.render();
  }

  private setViewState(newState: TodoItemViewState) {
    this.state = newState;
    this.render();
  }

  private render(): void {
    const container = this.containerEl.children[1];
    container.empty();
    container.createDiv('todo-item-view-container', (el) => {
      el.createDiv('todo-item-view-toolbar', (el) => {
        this.renderToolBar(el);
      });
      if (this.props.isIndexing) {
        this.renderStatus(el, 'Loading tasks…', 'Scanning your vault for outstanding tasks.', true);
        return;
      }

      const todos = this.props.todos.filter((todo) => this.filterForState(todo));
      if (todos.length === 0) {
        const { title, description } = EMPTY_STATES[this.state.activePane];
        this.renderStatus(el, title, description, false);
        return;
      }

      el.createDiv('todo-item-view-items', (el) => {
        this.renderItems(el, todos);
      });
    });
  }

  private renderStatus(container: HTMLDivElement, title: string, description: string, isLoading: boolean): void {
    container.createDiv({ cls: 'todo-item-view-status', attr: { role: 'status' } }, (el) => {
      const icon = el.createDiv({ cls: 'todo-item-view-status-icon', attr: { 'aria-hidden': 'true' } });
      if (isLoading) {
        icon.addClass('todo-item-view-spinner');
      } else {
        setIcon(icon, 'circle-check');
      }
      el.createDiv({ cls: 'todo-item-view-status-title', text: title });
      el.createDiv({ cls: 'todo-item-view-status-description', text: description });
    });
  }

  private renderToolBar(container: HTMLDivElement) {
    const activeClass = (pane: TodoItemViewPane) => {
      return pane === this.state.activePane ? ' active' : '';
    };

    const setActivePane = (pane: TodoItemViewPane) => {
      const newState = {
        ...this.state,
        activePane: pane,
      };
      this.setViewState(newState);
    };

    container.createDiv(`todo-item-view-toolbar-item${activeClass(TodoItemViewPane.Today)}`, (el) => {
      el.appendChild(RenderIcon(Icon.Today, 'Today'));
      el.onClickEvent(() => setActivePane(TodoItemViewPane.Today));
    });
    container.createDiv(`todo-item-view-toolbar-item${activeClass(TodoItemViewPane.Scheduled)}`, (el) => {
      el.appendChild(RenderIcon(Icon.Scheduled, 'Scheduled'));
      el.onClickEvent(() => setActivePane(TodoItemViewPane.Scheduled));
    });
    container.createDiv(`todo-item-view-toolbar-item${activeClass(TodoItemViewPane.Inbox)}`, (el) => {
      el.appendChild(RenderIcon(Icon.Inbox, 'Inbox'));
      el.onClickEvent(() => setActivePane(TodoItemViewPane.Inbox));
    });
    container.createDiv(`todo-item-view-toolbar-item${activeClass(TodoItemViewPane.Someday)}`, (el) => {
      el.appendChild(RenderIcon(Icon.Someday, 'Someday / Maybe'));
      el.onClickEvent(() => setActivePane(TodoItemViewPane.Someday));
    });
  }

  private renderItems(container: HTMLDivElement, todos: TodoItem[]) {
    todos
      .sort((a, b) => this.sortByActionDate(a, b))
      .forEach((todo) => {
        container.createDiv('todo-item-view-item', (el) => {
          el.createDiv('todo-item-view-item-checkbox', (el) => {
            el.createEl('input', { type: 'checkbox' }, (el) => {
              el.checked = todo.status === TodoItemStatus.Done;
              el.onClickEvent(() => {
                this.toggleTodo(todo);
              });
            });
          });
          el.createDiv('todo-item-view-item-description', (el) => {
            el.addEventListener('click', (event) => {
              const ElementType = el.ownerDocument.defaultView?.Element ?? Element;
              if (!(event.target instanceof ElementType)) return;

              const link = event.target.closest('a.internal-link');
              const linkText = link?.getAttribute('data-href') ?? link?.getAttribute('href');
              if (!linkText) return;

              // Route internal links through Obsidian before the anchor's default navigation.
              event.preventDefault();
              event.stopPropagation();
              void this.app.workspace.openLinkText(linkText, todo.sourceFilePath, Keymap.isModEvent(event))
                .catch((error: unknown) => console.error('[Vault Todos] Failed to open task link', error));
            }, { capture: true });
            void MarkdownRenderer.render(this.app, todo.description, el, todo.sourceFilePath, this);
            if (todo.actionDate) {
              el.createSpan('due-date', (el) => {
                if (todo.actionDate.startOf('day') < DateTime.now().startOf('day')) {
                  el.classList.add('overdue');
                } else if (todo.actionDate.startOf('day') > DateTime.now().startOf('day')) {
                  el.classList.add('future-due');
                }
                el.setText(this.props.formatDate(todo.actionDate));
              });
            }
          });
          el.createDiv('todo-item-view-item-link', (el) => {
            setIcon(el, 'external-link');
            el.setAttribute('aria-label', 'Open file');
            el.setAttribute('title', 'Open file');
            el.onClickEvent(() => {
              this.openFile(todo);
            });
          });
        });
      });
  }

  private filterForState(value: TodoItem): boolean {
    const isToday = (date: DateTime) => {
      const today = DateTime.now();
      return date.day == today.day && date.month == today.month && date.year == today.year;
    };

    const isBeforeToday = (date: DateTime) => {
      const today = DateTime.now();
      return date < today;
    };

    const isTodayNote = value.actionDate && (isToday(value.actionDate) || isBeforeToday(value.actionDate));
    const isScheduledNote = !value.isSomedayMaybeNote && value.actionDate && !isTodayNote;

    switch (this.state.activePane) {
      case TodoItemViewPane.Inbox:
        return !value.isSomedayMaybeNote && !isTodayNote && !isScheduledNote;
      case TodoItemViewPane.Scheduled:
        return isScheduledNote;
      case TodoItemViewPane.Someday:
        return value.isSomedayMaybeNote;
      case TodoItemViewPane.Today:
        return isTodayNote;
    }
  }

  private sortByActionDate(a: TodoItem, b: TodoItem): number {
    if (!a.actionDate && !b.actionDate) {
      if (a.isSomedayMaybeNote && !b.isSomedayMaybeNote) {
        return -1;
      }
      if (!a.isSomedayMaybeNote && b.isSomedayMaybeNote) {
        return 1;
      }
      return 0;
    }
    return a.actionDate < b.actionDate ? -1 : a.actionDate > b.actionDate ? 1 : 0;
  }

  private toggleTodo(todo: TodoItem): void {
    this.props.toggleTodo(todo, TodoItemStatus.toggleStatus(todo.status));
  }

  private openFile(todo: TodoItem): void {
    this.props.openFile(todo.sourceFilePath);
  }
}
