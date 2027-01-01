'use client';

import React, { ChangeEvent, useRef, useState } from 'react';
import { AlertCircle, Download, HardDrive, Lock, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { createBackupV3, parseBackup, type ParsedBackup } from '@/lib/backup/backupFormat';
import {
  decryptBackup,
  encryptBackup,
  isEncryptedBackupFile,
  MIN_PASSWORD_LENGTH,
  type EncryptedBackupFile,
} from '@/lib/backup/backupCrypto';
import { removeDuplicateNotes, removeDuplicateRecords, type DuplicateSummary } from '@/lib/backup/duplicates';
import type { NoteLogEntry } from '@/types';

const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
const card = 'bg-white dark:bg-[var(--surface)] rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-7 space-y-4';
const input = 'w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-nest-500/40';
const notice = (tone: 'error' | 'ok' | 'warn') =>
  `rounded-xl border p-3 text-xs ${tone === 'error'
    ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300'
    : tone === 'ok'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
      : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100'}`;

function download(name: string, contents: string) {
  const blob = new Blob([contents], { type: 'application/json' });
  if (blob.size > MAX_BACKUP_BYTES) throw new Error('This backup exceeds the 10 MB import limit. No file was downloaded. Keep your existing browser data unchanged; a larger-backup option is needed.');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface Pending {
  parsed: ParsedBackup;
  data: ParsedBackup['backup'];
  duplicates: DuplicateSummary;
  notes: NoteLogEntry[];
}

export default function PrivacyDataSection() {
  const {
    manualReadings, meals, insulinLogs, activityLogs, feedbackList,
    notes, appointmentQuestions, kitItems, targetRange, importLocalDataBackup, deleteAllPersonalData, localDataError,
  } = useApp();

  const [encrypt, setEncrypt] = useState(true);
  const [plaintextConfirmed, setPlaintextConfirmed] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [encryptedFile, setEncryptedFile] = useState<EncryptedBackupFile | null>(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [safetyCopy, setSafetyCopy] = useState(true);
  const [safetyPassword, setSafetyPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [restoreRange, setRestoreRange] = useState(false);
  const selection = useRef(0);

  const personal = {
    readings: manualReadings.filter((r) => !r.isDemo).length,
    meals: meals.filter((m) => !m.isDemo).length,
    insulin: insulinLogs.filter((i) => !i.isDemo).length,
    activity: activityLogs.filter((a) => !a.isDemo).length,
  };
  const sample = {
    meals: meals.filter((m) => m.isDemo).length,
    insulin: insulinLogs.filter((i) => i.isDemo).length,
    activity: activityLogs.filter((a) => a.isDemo).length,
  };
  const noteCount = notes.filter((n) => !n.isDemo).length;
  const personalTotal = personal.readings + personal.meals + personal.insulin + personal.activity + noteCount + feedbackList.length + appointmentQuestions.length + kitItems.length;
  const needsSafetyCopy = personalTotal > 0 || targetRange.low !== 70 || targetRange.high !== 180;
  const sampleTotal = sample.meals + sample.insulin + sample.activity;

  const reset = () => { setError(null); setStatus(null); };

  const buildBackupText = () => JSON.stringify(
    createBackupV3({ manualReadings, meals, insulinLogs, activityLogs, feedbackList }, notes, { appointmentQuestions, kit: kitItems, targetRange })
  );

  const writeBackup = async (prefix: string, protection: { password: string } | { plaintextConfirmed: true }) => {
    const text = buildBackupText();
    const stamp = new Date().toISOString().slice(0, 10);
    if ('password' in protection) {
      const file = await encryptBackup(text, protection.password);
      download(`${prefix}-${stamp}.encrypted.json`, JSON.stringify(file));
    } else if (protection.plaintextConfirmed === true) {
      download(`${prefix}-${stamp}.json`, text);
    }
  };

  const handleExport = async () => {
    if (busy) return;
    reset();
    if (!encrypt && !plaintextConfirmed) { setError('Confirm that you want an unencrypted backup.'); return; }
    setBusy(true);
    try {
      await writeBackup('GlucoNest-backup', encrypt ? { password } : { plaintextConfirmed: true });
      setStatus(encrypt
        ? 'Encrypted backup downloaded. GlucoNest cannot recover the password; without it the file cannot be opened.'
        : 'Backup downloaded. It is not encrypted and contains personal health information, so store it privately.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The backup could not be created.');
    } finally {
      setPassword('');
      setEncrypt(true);
      setPlaintextConfirmed(false);
      setBusy(false);
    }
  };

  const prepare = (value: unknown) => {
    const parsed = parseBackup(value);
    const { data, duplicates } = removeDuplicateRecords(
      { manualReadings, meals, insulinLogs, activityLogs }, parsed.backup.data
    );
    const noteResult = removeDuplicateNotes(notes, parsed.notes);
    setRestoreRange(false);
    setPending({
      parsed,
      data: { ...parsed.backup, data },
      duplicates: { ...duplicates, total: duplicates.total + noteResult.duplicates },
      notes: noteResult.notes,
    });
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    if (busy) return;
    const mine = ++selection.current;
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    reset(); setPending(null); setEncryptedFile(null); setRestorePassword(''); setSafetyPassword(''); setSafetyCopy(true);
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('Backup files must be 10 MB or smaller.');
      let json: unknown;
      try { json = JSON.parse(await file.text()); } catch { throw new Error('This file is not a valid GlucoNest backup (it is not readable JSON).'); }
      if (mine !== selection.current) return;
      if (isEncryptedBackupFile(json)) setEncryptedFile(json);
      else prepare(json);
    } catch (e) {
      if (mine === selection.current) setError(e instanceof Error ? e.message : 'The file could not be read.');
    } finally {
      if (mine === selection.current) setBusy(false);
    }
  };

  const handleDecrypt = async () => {
    if (!encryptedFile || busy) return;
    const mine = selection.current;
    reset(); setBusy(true);
    try {
      const value = JSON.parse(await decryptBackup(encryptedFile, restorePassword));
      if (mine !== selection.current) return;
      prepare(value);
      setEncryptedFile(null);
    } catch (e) {
      if (mine === selection.current) setError(e instanceof Error ? e.message : 'The backup could not be decrypted.');
    } finally {
      if (mine === selection.current) { setRestorePassword(''); setBusy(false); }
    }
  };

  const handleRestore = async () => {
    if (!pending || busy) return;
    reset();
    if (safetyCopy && needsSafetyCopy && safetyPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`Enter a safety-copy password of at least ${MIN_PASSWORD_LENGTH} characters, or explicitly skip the safety copy.`);
      return;
    }
    setBusy(true);
    try {
      // Protect against accidental loss: save what is here now before merging.
      if (safetyCopy && needsSafetyCopy) await writeBackup('GlucoNest-before-restore', { password: safetyPassword });
      importLocalDataBackup(pending.data, pending.notes, pending.parsed.extras, restoreRange);
      const added = Object.values(pending.data.data).reduce((n, list) => n + list.length, 0) + pending.notes.length + (pending.parsed.extras?.appointmentQuestions.length ?? 0) + (pending.parsed.extras?.kit.length ?? 0);
      setStatus(`Restore complete: ${added} record${added === 1 ? '' : 's'} merged, ${pending.duplicates.total} duplicate${pending.duplicates.total === 1 ? '' : 's'} skipped. Existing records not in the file were kept.`);
      setPending(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The backup could not be restored.');
    } finally { setSafetyPassword(''); setBusy(false); }
  };

  const handleDelete = () => {
    if (busy) return;
    reset();
    if (deleteAllPersonalData()) {
      setConfirmText('');
      setPending(null); setEncryptedFile(null); setRestorePassword(''); setSafetyPassword(''); setPassword('');
      setSafetyCopy(true); setEncrypt(true); setPlaintextConfirmed(false);
      setStatus('All personal records and personal settings were deleted from this browser. Sample data is shown again and is clearly labelled.');
    } else {
      setError('Some data could not be deleted. Clear this site’s data in your browser settings.');
    }
  };

  const pendingCount = pending ? Object.values(pending.data.data).reduce((n, list) => n + list.length, 0) + pending.notes.length + (pending.parsed.extras?.appointmentQuestions.length ?? 0) + (pending.parsed.extras?.kit.length ?? 0) : 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      <section className={card} aria-labelledby="stored-heading">
        <div className="flex items-start gap-3">
          <HardDrive className="w-5 h-5 mt-0.5 text-nest-700 dark:text-nest-300" aria-hidden="true" />
          <div>
            <h2 id="stored-heading" className="font-semibold text-slate-900 dark:text-white">What is stored on this device</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Your records live only in this browser&apos;s storage. They are not uploaded, there is no account, and clearing site data or switching browser removes them unless you have a backup.
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {([['Glucose readings', personal.readings], ['Meals', personal.meals], ['Insulin entries', personal.insulin], ['Activities', personal.activity], ['Notes', noteCount], ['Feedback', feedbackList.length], ['Appointment questions', appointmentQuestions.length], ['Kit items', kitItems.length]] as const).map(([label, count]) => (
            <div key={label} className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
              <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
              <dd className="text-lg font-semibold text-slate-900 dark:text-white">{count}</dd>
            </div>
          ))}
        </dl>
        <p className="text-[11px] text-slate-600 dark:text-slate-400">
          {sampleTotal > 0
            ? `${sampleTotal} sample record${sampleTotal === 1 ? '' : 's'} are shown for demonstration only. They are kept separate from your personal records and are never exported or counted above.`
            : 'No sample records are currently shown.'} Nightscout addresses, tokens and fetched readings are held in memory only and are never saved or exported.
        </p>
        {localDataError && <p role="alert" className={notice('error')}>{localDataError}</p>}
      </section>

      <section className={card} aria-labelledby="export-heading">
        <div className="flex items-start gap-3">
          <Download className="w-5 h-5 mt-0.5 text-nest-700 dark:text-nest-300" aria-hidden="true" />
          <div>
            <h2 id="export-heading" className="font-semibold text-slate-900 dark:text-white">Export a backup</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Backups include your saved logs, notes, feedback, appointment questions, kit and glucose range. Notification schedules and display preferences stay on this device; Nightscout credentials and fetched readings are never included.</p>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          <input type="checkbox" disabled={busy} checked={encrypt} onChange={(e) => {
            setEncrypt(e.target.checked); setPassword(''); setPlaintextConfirmed(false);
          }} />
          <Lock className="w-3.5 h-3.5" aria-hidden="true" /> Protect with a password (AES-256 encryption)
        </label>
        {encrypt && (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Backup password (at least {MIN_PASSWORD_LENGTH} characters)
              <input type="password" disabled={busy} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} mt-1.5`} />
            </label>
            <p className={notice('warn')}>If you forget this password the backup cannot be opened, and GlucoNest cannot recover it.</p>
          </div>
        )}
        {!encrypt && (
          <div className={notice('warn')}>
            <label className="flex items-start gap-2">
              <input type="checkbox" disabled={busy} checked={plaintextConfirmed} onChange={(e) => setPlaintextConfirmed(e.target.checked)} />
              I understand that an unencrypted backup contains readable personal health information. Anyone with access to the file can read it.
            </label>
          </div>
        )}
        <button type="button" onClick={() => void handleExport()} disabled={busy || (encrypt ? password.length < MIN_PASSWORD_LENGTH : !plaintextConfirmed)} className="button-secondary">
          <Download className="w-4 h-4" /> {encrypt ? 'Export encrypted backup' : 'Export unencrypted backup'}
        </button>
      </section>

      <section className={card} aria-labelledby="restore-heading">
        <div className="flex items-start gap-3">
          <Upload className="w-5 h-5 mt-0.5 text-nest-700 dark:text-nest-300" aria-hidden="true" />
          <div>
            <h2 id="restore-heading" className="font-semibold text-slate-900 dark:text-white">Restore from a backup</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Older GlucoNest backups still work. Records are checked before anything changes, duplicates are skipped, and existing records are kept.
            </p>
          </div>
        </div>
        <label className="focus-within:ring-2 focus-within:ring-nest-500 inline-flex h-10 w-fit cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
          <Upload className="h-4 w-4" /> Choose backup file
          <input type="file" disabled={busy} accept="application/json,.json" onChange={(e) => void handleFile(e)} className="sr-only" aria-label="Choose GlucoNest backup file" />
        </label>
        {busy && <p role="status" className="text-sm text-slate-500 dark:text-slate-400">Working…</p>}

        {encryptedFile && (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              This backup is password protected. Enter its password
              <input type="password" disabled={busy} autoComplete="current-password" value={restorePassword} onChange={(e) => setRestorePassword(e.target.value)} className={`${input} mt-1.5`} />
            </label>
            <button type="button" onClick={() => void handleDecrypt()} disabled={busy || !restorePassword} className="button-secondary">Unlock backup</button>
          </div>
        )}

        {pending && (
          <div className={`${notice('warn')} space-y-3`}>
            <p>
              Backup format {pending.parsed.sourceVersion}, created {new Date(pending.parsed.backup.exportedAt).toLocaleString()}. {pendingCount} record{pendingCount === 1 ? '' : 's'} will be merged
              ({pending.data.data.manualReadings.length} readings, {pending.data.data.meals.length} meals, {pending.data.data.insulinLogs.length} insulin, {pending.data.data.activityLogs.length} activities, {pending.notes.length} notes, {pending.parsed.extras?.appointmentQuestions.length ?? 0} questions, {pending.parsed.extras?.kit.length ?? 0} kit items).
              {pending.duplicates.total > 0 && ` ${pending.duplicates.total} duplicate${pending.duplicates.total === 1 ? '' : 's'} already on this device will be skipped.`}
            </p>
            {pending.parsed.extras && (
              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" checked={restoreRange} disabled={busy} onChange={e => setRestoreRange(e.target.checked)} />
                <span>Also restore saved glucose range ({pending.parsed.extras.targetRange.low}–{pending.parsed.extras.targetRange.high} mg/dL). Leave unchecked to keep the range on this device.</span>
              </label>
            )}
            {pending.parsed.warnings.length > 0 && (
              <ul className="list-disc pl-4 space-y-1">{pending.parsed.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            )}
            {needsSafetyCopy && (
              <div className="space-y-2">
                <label className="flex items-center gap-2 font-medium">
                  <input type="checkbox" disabled={busy} checked={safetyCopy} onChange={(e) => { setSafetyCopy(e.target.checked); setSafetyPassword(''); }} />
                  Download an encrypted safety copy of my current records first
                </label>
                {safetyCopy ? (
                  <label className="block">
                    Safety-copy password (at least {MIN_PASSWORD_LENGTH} characters; keep it private)
                    <input type="password" autoComplete="new-password" disabled={busy} value={safetyPassword}
                      onChange={(e) => setSafetyPassword(e.target.value)} className={`${input} mt-1.5`} />
                  </label>
                ) : <p>No safety copy will be created. Existing records may change during restore.</p>}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void handleRestore()} disabled={busy || (safetyCopy && needsSafetyCopy && safetyPassword.length < MIN_PASSWORD_LENGTH)} className="h-9 px-3 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold">Confirm restore</button>
              <button type="button" onClick={() => { setPending(null); setSafetyPassword(''); }} disabled={busy} className="h-9 px-3 rounded-xl border border-amber-300 dark:border-amber-800 text-xs font-semibold">Cancel</button>
            </div>
          </div>
        )}
      </section>

      {error && <p role="alert" className={notice('error')}><AlertCircle className="inline w-4 h-4 mr-1" aria-hidden="true" />{error}</p>}
      {status && <p role="status" className={notice('ok')}>{status}</p>}

      <section className={`${card} border-rose-200 dark:border-rose-900/60`} aria-labelledby="delete-heading">
        <div className="flex items-start gap-3">
          <Trash2 className="w-5 h-5 mt-0.5 text-rose-700 dark:text-rose-300" aria-hidden="true" />
          <div>
            <h2 id="delete-heading" className="font-semibold text-slate-900 dark:text-white">Delete all personal data</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Permanently removes your glucose readings, meals, insulin and activity entries, notes, feedback, appointment questions, My Kit items, target range and reminders from this browser. Version 3 backups include appointment questions and kit items. Reminder schedules and display preferences are not included. Theme, language and unit preferences are kept. This cannot be undone. Export a backup first if you may want these records again.
            </p>
          </div>
        </div>
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
          Type DELETE to confirm
          <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" spellCheck={false} className={`${input} mt-1.5 max-w-xs`} />
        </label>
        <button type="button" onClick={handleDelete} disabled={busy || confirmText !== 'DELETE'} className="h-10 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2">
          <Trash2 className="w-4 h-4" /> Delete all personal data
        </button>
      </section>

      <p className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
        GlucoNest is an educational self-tracking companion, not a medical device. Browser storage is not encrypted by default; use a device passcode and keep backup files private.
      </p>
    </div>
  );
}
