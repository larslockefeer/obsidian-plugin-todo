import { DateTime } from 'luxon';

export enum TodoItemStatus {
  Todo,
  Done,
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- Namespace merges with the enum to expose status helpers.
export namespace TodoItemStatus {
  export function toggleStatus(status: TodoItemStatus): TodoItemStatus {
    switch (status) {
      case TodoItemStatus.Todo:
        return TodoItemStatus.Done;
      case TodoItemStatus.Done:
        return TodoItemStatus.Todo;
    }
  }
}

export class TodoItem {
  public sourceFilePath: string;
  public startIndex: number;
  public length: number;
  public sourceText?: string;

  public status: TodoItemStatus;
  public description: string;
  public actionDate?: DateTime;
  public isSomedayMaybeNote: boolean;

  constructor(
    status: TodoItemStatus,
    description: string,
    isSomedayMaybeNote: boolean,
    sourceFilePath: string,
    startIndex: number,
    length: number,
    actionDate?: DateTime,
    sourceText?: string,
  ) {
    this.status = status;
    this.description = description;
    this.actionDate = actionDate;
    this.isSomedayMaybeNote = isSomedayMaybeNote;
    this.sourceFilePath = sourceFilePath;
    this.startIndex = startIndex;
    this.length = length;
    this.sourceText = sourceText;
  }
}
