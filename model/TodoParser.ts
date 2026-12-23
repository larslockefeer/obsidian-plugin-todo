import { DateParser } from '../util/DateParser';
import { TodoItem, TodoItemStatus } from '../model/TodoItem';
import { DateTime } from 'luxon';
import { extractDueDateFromDailyNotesFile } from '../util/DailyNoteParser';

interface CodeFence {
  marker: string;
  length: number;
  quoteDepth: number;
  listIndentation?: number;
}

export class TodoParser {
  private dateParser: DateParser;

  constructor(dateParser: DateParser) {
    this.dateParser = dateParser;
  }

  async parseTasks(filePath: string, fileContents: string, outstandingOnly = false): Promise<TodoItem[]> {
    // Every supported task has a list marker before its checkbox.
    if (!/[-+*.)][ \t]+\[[ \txX]?\]/.test(fileContents)) {
      return [];
    }

    const todos: TodoItem[] = [];
    const listPattern = /^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]+/;
    const taskPattern = /^\[([ \txX]?)\](?:[ \t]+(.*)|$)$/;
    const listIndentations: number[] = [];
    let previousQuoteDepth = 0;
    let fence: CodeFence | undefined;
    let inComment = false;

    // Without fences or comments, only list-like lines can produce tasks.
    const needsContext = fileContents.includes('```') || fileContents.includes('~~~') || fileContents.includes('%%');
    const lines = needsContext
      ? fileContents.matchAll(/([^\r\n]*)(?:\r\n|\r|\n|$)/g)
      : fileContents.matchAll(/(?:^|[\r\n])([ \t]*(?:[>+*-]|\d)[^\r\n]*)(?=[\r\n]|$)/g);
    for (const line of lines) {
      const rawLine = line[1];
      // Ordinary prose outside a list, quote, fence or comment cannot change parser state.
      if (
        !fence &&
        !inComment &&
        listIndentations.length === 0 &&
        previousQuoteDepth === 0 &&
        !/^[ \t]*(?:[>+*~`-]|\d)/.test(rawLine) &&
        !rawLine.includes('%%')
      ) {
        continue;
      }

      const quotePrefix = rawLine.match(/^(?:[ \t]*>[ \t]?)+/)?.[0] ?? '';
      const quoteDepth = quotePrefix.match(/>/g)?.length ?? 0;
      const content = rawLine.slice(quotePrefix.length);
      const indentation = this.indentationWidth(content.match(/^[ \t]*/)?.[0] ?? '');
      const isBlank = content.trim().length === 0;

      // Leaving a blockquote or list item also closes any fenced block inside it.
      if (
        fence &&
        (quoteDepth < fence.quoteDepth ||
          (quoteDepth === fence.quoteDepth &&
            !isBlank &&
            fence.listIndentation !== undefined &&
            indentation < fence.listIndentation))
      ) {
        fence = undefined;
      }

      if (fence) {
        const closing = content.match(/^[ \t]*(`{3,}|~{3,})[ \t]*$/);
        if (
          closing &&
          quoteDepth === fence.quoteDepth &&
          closing[1][0] === fence.marker &&
          closing[1].length >= fence.length
        ) {
          fence = undefined;
        }
        continue;
      }

      if (quoteDepth !== previousQuoteDepth) {
        listIndentations.length = 0;
        previousQuoteDepth = quoteDepth;
      }

      if (!isBlank) {
        while (listIndentations.length && indentation < listIndentations[listIndentations.length - 1]) {
          listIndentations.pop();
        }
      }

      if (!inComment) {
        const listPrefix = content.match(listPattern)?.[0] ?? '';
        if (listPrefix) {
          listIndentations.push(this.indentationWidth(listPrefix));
        }

        const itemContent = content.slice(listPrefix.length);
        const opening = itemContent.match(/^[ \t]*(`{3,}|~{3,})(.*)$/);
        if (opening && (opening[1][0] === '~' || !opening[2].includes('`'))) {
          fence = {
            marker: opening[1][0],
            length: opening[1].length,
            quoteDepth,
            listIndentation: listIndentations[listIndentations.length - 1],
          };
          continue;
        }

        const task = listPrefix && itemContent.match(taskPattern);
        if (task && (!outstandingOnly || task[1].toLowerCase() !== 'x')) {
          const lineStart = (line.index ?? 0) + line[0].indexOf(rawLine);
          todos.push(this.parseTask(filePath, task, lineStart + quotePrefix.length + listPrefix.length));
        }
      }

      if (content.includes('%%')) {
        inComment = this.updateCommentState(content, inComment);
      }
    }

    return todos;
  }

  private indentationWidth(prefix: string): number {
    let width = 0;
    for (const character of prefix) {
      width += character === '\t' ? 4 - (width % 4) : 1;
    }
    return width;
  }

  private updateCommentState(content: string, inComment: boolean): boolean {
    // Comment delimiters inside escaped text or inline code are literal.
    const delimiters = /\\.|`+|%%/g;
    for (let delimiter = delimiters.exec(content); delimiter; delimiter = delimiters.exec(content)) {
      if (delimiter[0] === '%%') {
        inComment = !inComment;
      } else if (!inComment && delimiter[0][0] === '`') {
        const codeMarkers = /`+/g;
        codeMarkers.lastIndex = delimiters.lastIndex;
        for (let closing = codeMarkers.exec(content); closing; closing = codeMarkers.exec(content)) {
          if (closing[0] === delimiter[0]) {
            delimiters.lastIndex = codeMarkers.lastIndex;
            break;
          }
        }
      }
    }
    return inComment;
  }

  private parseTask(filePath: string, entry: RegExpMatchArray, startIndex: number): TodoItem {
    const status = entry[1].toLowerCase() === 'x' ? TodoItemStatus.Done : TodoItemStatus.Todo;
    const description = entry[2] ?? '';

    const actionDate = this.parseDueDate(description, filePath);
    const descriptionWithoutDate = this.dateParser.removeDate(description);
    const somedayPattern = /#(someday)/g;
    const isSomedayMaybeTask = description.match(somedayPattern) != null;

    return new TodoItem(
      status,
      descriptionWithoutDate,
      isSomedayMaybeTask,
      filePath,
      startIndex,
      entry[0].length,
      !isSomedayMaybeTask ? actionDate : undefined,
      entry[0],
    );
  }

  private parseDueDate(description: string, filePath: string): DateTime | undefined {
    const taggedDueDate = this.dateParser.parseDate(description);
    if (taggedDueDate) {
      return taggedDueDate;
    }
    return extractDueDateFromDailyNotesFile(filePath);
  }
}
