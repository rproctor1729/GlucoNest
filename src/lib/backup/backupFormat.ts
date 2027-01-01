import type { NoteLogEntry } from '../../types';
import { isQuestionList, type AppointmentQuestion } from '../appointment/prep';
import { isKitList, type KitItem } from '../kit/kit';
import {
  createLocalDataBackup,
  isArrayOf,
  isNoteLogEntry,
  parseLocalDataBackup,
  type LocalDataBackup,
} from '../localData';

/** Version written by this release. Versions 1 and 2 remain importable. */
export const BACKUP_SCHEMA_VERSION = 3;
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

export interface BackupExtras {
  appointmentQuestions: AppointmentQuestion[];
  kit: KitItem[];
  targetRange: { low: number; high: number };
}

export interface BackupV3 extends Omit<BackupV2, 'schemaVersion' | 'recordCounts'> {
  schemaVersion: 3;
  extras: BackupExtras;
  recordCounts: Record<keyof BackupData | 'notes' | 'appointmentQuestions' | 'kit', number>;
}

export function isBackupTargetRange(value: unknown): value is BackupExtras['targetRange'] {
  return isObject(value) && typeof value.low === 'number' && typeof value.high === 'number' &&
    Number.isFinite(value.low) && Number.isFinite(value.high) &&
    value.low >= 20 && value.high <= 400 && value.low < value.high;
}

export function createBackupV3(data: BackupData, notes: readonly NoteLogEntry[], extras: BackupExtras): BackupV3 {
  if (!isQuestionList(extras.appointmentQuestions) || !isKitList(extras.kit) || !isBackupTargetRange(extras.targetRange)) {
    throw new Error('Saved appointment, kit or range data could not be included. Check your records before exporting.');
  }
  const base = createBackupV2(data, notes);
  return {
    ...base, schemaVersion: 3, extras,
    recordCounts: { ...base.recordCounts, appointmentQuestions: extras.appointmentQuestions.length, kit: extras.kit.length },
  };
}

export interface ParsedBackup {
  /** Normalised to the shape the app already imports. */
  backup: LocalDataBackup;
  sourceVersion: 1 | 2 | 3;
  /** Older formats have no extra collections or range setting. */
  extras?: BackupExtras;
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
    recordCounts: { ...countRecords(base.data), notes: notes.filter(note => !note.isDemo).length },
    data: base.data,
    notes: notes.filter((note) => !note.isDemo),
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates a v1, v2 or v3 backup. Throws a user-readable Error for files that are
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
  if (version !== 1 && version !== 2 && version !== 3) {
    throw new Error('This file is not a supported GlucoNest data backup.');
  }

  // All versions share the v1 core record validators.
  const parsed = parseLocalDataBackup({ ...value, schemaVersion: 1 });
  const warnings: string[] = [];

  let notes: NoteLogEntry[] = [];
  if (value.notes !== undefined) {
    if (!isArrayOf(value.notes, isNoteLogEntry)) {
      throw new Error('This backup contains invalid note records. No data was imported.');
    }
    notes = value.notes;
  }

  let extras: BackupExtras | undefined;
  if (version === 3) {
    if (!isObject(value.extras) || !isQuestionList(value.extras.appointmentQuestions) ||
        !isKitList(value.extras.kit) || !isBackupTargetRange(value.extras.targetRange)) {
      throw new Error('This backup contains invalid appointment questions, kit items or target range. No data was imported.');
    }
    extras = { appointmentQuestions: value.extras.appointmentQuestions, kit: value.extras.kit, targetRange: value.extras.targetRange };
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
    ...notes,
  ].filter((record) => Date.parse(record.timestamp) > limit).length;
  if (futureDated > 0) {
    warnings.push(
      `${futureDated} record${futureDated === 1 ? ' has a' : 's have'} timestamp${futureDated === 1 ? '' : 's'} more than a day in the future. Check the date and time settings of the device that created this backup.`
    );
  }

  if (version >= 2 && isObject(value.recordCounts)) {
    const stated = value.recordCounts;
    const actual = { ...countRecords(parsed.data), notes: notes.length, ...(extras ? { appointmentQuestions: extras.appointmentQuestions.length, kit: extras.kit.length } : {}) };
    const mismatch = (Object.keys(actual) as (keyof typeof actual)[]).some(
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
    extras,
    warnings,
  };
}
