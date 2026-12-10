import type { NoteLogEntry } from '../../types';
import {
  createLocalDataBackup,
  isArrayOf,
  isNoteLogEntry,
  parseLocalDataBackup,
  type LocalDataBackup,
} from '../localData';

/** Version written by this release. Version 1 backups remain importable. */
export const BACKUP_SCHEMA_VERSION = 2;
export const MIN_GLUCOSE_MG_DL = 20;
export const MAX_GLUCOSE_MG_DL = 600;
/** Records dated further than this past "now" are treated as suspect. */
export const FUTURE_TOLERANCE_MS = 24 * 60 * 60 * 1000;

export type BackupData = LocalDataBackup['data'];

export interface BackupV2 {
  app: 'GlucoNest';
  schemaVersion: 2;
  exportedAt: string;
  /** Informational only; the importer always recounts from the data itself. */
  recordCounts: Record<keyof BackupData | 'notes', number>;
  data: BackupData;
  /** Timeline notes and sensor changes. Absent in backups made before notes existed. */
  notes: NoteLogEntry[];
}

export interface ParsedBackup {
  /** Normalised to the shape the app already imports. */
  backup: LocalDataBackup;
  sourceVersion: 1 | 2;
  /** Timeline notes from the file (empty for older backups). */
  notes: NoteLogEntry[];
  /** Human-readable notes about records that were excluded or look unusual. */
  warnings: string[];
}

function countRecords(data: BackupData): Record<keyof BackupData, number> {
  return {
    manualReadings: data.manualReadings.length,
    meals: data.meals.length,
    insulinLogs: data.insulinLogs.length,
    activityLogs: data.activityLogs.length,
    feedbackList: data.feedbackList.length,
  };
}

/** Sample records and Nightscout data are never included (see createLocalDataBackup). */
export function createBackupV2(data: BackupData, notes: readonly NoteLogEntry[] = []): BackupV2 {
  const base = createLocalDataBackup(data);
  return {
    app: 'GlucoNest',
    schemaVersion: 2,
    exportedAt: base.exportedAt,
    recordCounts: { ...countRecords(base.data), notes: notes.length },
    data: base.data,
    notes: notes.filter((note) => !note.isDemo),
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates a v1 or v2 backup. Throws a user-readable Error for files that are
 * not backups, are from a newer app version, or contain invalid records.
 * Glucose values outside 20-600 mg/dL are excluded and reported, and future-dated
 * records are kept but reported, so nothing is silently discarded.
 */
export function parseBackup(value: unknown, now: number = Date.now()): ParsedBackup {
  if (!isObject(value) || value.app !== 'GlucoNest') {
    throw new Error('This file is not a supported GlucoNest data backup.');
  }
  const version = value.schemaVersion;
  if (typeof version === 'number' && version > BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `This backup was created by a newer version of GlucoNest (format ${version}). Update the app, then try again. No data was imported.`
    );
  }
  if (version !== 1 && version !== 2) {
    throw new Error('This file is not a supported GlucoNest data backup.');
  }

  // v2 adds only metadata, so both versions share the v1 record validators.
  const parsed = parseLocalDataBackup({ ...value, schemaVersion: 1 });
  const warnings: string[] = [];

  let notes: NoteLogEntry[] = [];
  if (value.notes !== undefined) {
    if (!isArrayOf(value.notes, isNoteLogEntry)) {
      throw new Error('This backup contains invalid note records. No data was imported.');
    }
    notes = value.notes;
  }

  const validReadings = parsed.data.manualReadings.filter(
    (reading) => reading.value >= MIN_GLUCOSE_MG_DL && reading.value <= MAX_GLUCOSE_MG_DL
  );
  const excluded = parsed.data.manualReadings.length - validReadings.length;
  if (excluded > 0) {
    warnings.push(
      `${excluded} glucose reading${excluded === 1 ? ' was' : 's were'} excluded because the value is outside ${MIN_GLUCOSE_MG_DL}-${MAX_GLUCOSE_MG_DL} mg/dL.`
    );
  }

  const limit = now + FUTURE_TOLERANCE_MS;
  const futureDated = [
    ...validReadings,
    ...parsed.data.meals,
    ...parsed.data.insulinLogs,
    ...parsed.data.activityLogs,
  ].filter((record) => Date.parse(record.timestamp) > limit).length;
  if (futureDated > 0) {
    warnings.push(
      `${futureDated} record${futureDated === 1 ? ' has a' : 's have'} timestamp${futureDated === 1 ? '' : 's'} more than a day in the future. Check the date and time settings of the device that created this backup.`
    );
  }

  if (version === 2 && isObject(value.recordCounts)) {
    const stated = value.recordCounts;
    const actual = countRecords(parsed.data);
    const mismatch = (Object.keys(actual) as (keyof BackupData)[]).some(
      (key) => typeof stated[key] === 'number' && stated[key] !== actual[key]
    );
    if (mismatch) {
      warnings.push('The record counts stored in this file do not match its contents; the file may have been edited.');
    }
  }

  return {
    backup: { ...parsed, data: { ...parsed.data, manualReadings: validReadings } },
    sourceVersion: version,
    notes,
    warnings,
  };
}
