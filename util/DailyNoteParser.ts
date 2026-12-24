import {
  appHasDailyNotesPluginLoaded,
  getDailyNoteSettings,
  getDateFromPath,
} from 'obsidian-daily-notes-interface';
import { DateTime } from 'luxon';
import { moment } from 'obsidian';
import type Moment from 'moment';

export const extractDueDateFromDailyNotesFile = (filePath: string): DateTime | undefined => {
  const dailyNotesSettings = getDailyNoteSettings();
  if (!dailyNotesSettings) {
    return undefined;
  }

  const normalizedFilePath = filePath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const normalizedFolder = (dailyNotesSettings.folder ?? '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const lastSlash = normalizedFilePath.lastIndexOf('/');
  const parentFolder = lastSlash === -1 ? '' : normalizedFilePath.slice(0, lastSlash);

  if (normalizedFolder.length === 0 && !appHasDailyNotesPluginLoaded()) {
    return undefined;
  }

  const format = dailyNotesSettings.format;
  if (format?.includes('/')) {
    const folderPrefix = normalizedFolder ? normalizedFolder + '/' : '';
    if (!normalizedFilePath.startsWith(folderPrefix)) return undefined;

    const relativePath = normalizedFilePath.slice(folderPrefix.length).replace(/\.md$/i, '');
    const date = (moment as unknown as typeof Moment)(relativePath, format, true);
    // Match Obsidian's generated path, including any repeated date fields.
    return date.isValid() && date.format(format) === relativePath ? DateTime.fromISO(date.toISOString()) : undefined;
  }

  if (parentFolder !== normalizedFolder) {
    return undefined;
  }

  const dueDate = getDateFromPath(normalizedFilePath, 'day');
  return dueDate == null ? undefined : DateTime.fromISO(dueDate.toISOString());
};
