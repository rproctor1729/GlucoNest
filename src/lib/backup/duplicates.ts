import type { NoteLogEntry } from '../../types';
import type { BackupData } from './backupFormat';

type Stamped = { timestamp: string };

const ms = (record: Stamped) => Date.parse(record.timestamp);

// Signatures describe "the same real-world entry" even when ids differ
// (for example the same reading imported from CSV and from a backup).
export const signatures = {
  reading: (r: BackupData['manualReadings'][number]) => `${ms(r)}:${r.value}`,
  meal: (r: BackupData['meals'][number]) => `${ms(r)}:${r.name.trim().toLowerCase()}:${r.totalCarbs}`,
  insulin: (r: BackupData['insulinLogs'][number]) => `${ms(r)}:${r.type}:${r.units}`,
  activity: (r: BackupData['activityLogs'][number]) => `${ms(r)}:${r.type}:${r.durationMinutes}`,
};

export interface DuplicateSummary {
  manualReadings: number;
  meals: number;
  insulinLogs: number;
  activityLogs: number;
  total: number;
}

function newOnly<T extends { id?: string }>(
  existing: readonly T[],
  incoming: readonly T[],
  signature: (record: T) => string
): { kept: T[]; duplicates: number } {
  const knownIds = new Set(existing.map((r) => r.id));
  const knownSignatures = new Set(existing.map(signature));
  const kept: T[] = [];
  let duplicates = 0;
  for (const record of incoming) {
    const sig = signature(record);
    // Same id means "update this record" (existing merge behaviour); keep it.
    // A different id with an identical signature is a duplicate entry.
    if (!knownIds.has(record.id) && knownSignatures.has(sig)) {
      duplicates += 1;
      continue;
    }
    knownSignatures.add(sig);
    kept.push(record);
  }
  return { kept, duplicates };
}

/** Removes incoming records that duplicate an existing entry under a different id. */
export function removeDuplicateRecords(
  existing: Omit<BackupData, 'feedbackList'>,
  incoming: BackupData
): { data: BackupData; duplicates: DuplicateSummary } {
  const readings = newOnly(existing.manualReadings, incoming.manualReadings, signatures.reading);
  const meals = newOnly(existing.meals.filter((m) => !m.isDemo), incoming.meals, signatures.meal);
  const insulin = newOnly(existing.insulinLogs.filter((i) => !i.isDemo), incoming.insulinLogs, signatures.insulin);
  const activity = newOnly(existing.activityLogs.filter((a) => !a.isDemo), incoming.activityLogs, signatures.activity);
  return {
    data: {
      manualReadings: readings.kept,
      meals: meals.kept,
      insulinLogs: insulin.kept,
      activityLogs: activity.kept,
      feedbackList: incoming.feedbackList,
    },
    duplicates: {
      manualReadings: readings.duplicates,
      meals: meals.duplicates,
      insulinLogs: insulin.duplicates,
      activityLogs: activity.duplicates,
      total: readings.duplicates + meals.duplicates + insulin.duplicates + activity.duplicates,
    },
  };
}

/** Notes: same id is an update; a different id with the same time, category and text is a duplicate. */
export function removeDuplicateNotes(
  existing: readonly NoteLogEntry[],
  incoming: readonly NoteLogEntry[]
): { notes: NoteLogEntry[]; duplicates: number } {
  const signature = (n: NoteLogEntry) => `${Date.parse(n.timestamp)}:${n.category}:${n.content.trim().toLowerCase()}`;
  const { kept, duplicates } = newOnly(existing, incoming, signature);
  return { notes: kept, duplicates };
}
