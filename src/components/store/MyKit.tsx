'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { LOCAL_DATA_KEYS } from '@/lib/localData';
import { recordId } from '@/utils/recordId';
import {
  MAX_LABEL_LENGTH, STARTER_LABELS, addItem, expiryStatus, expiryText, parseKit, removeItem, resetPacked, setPacked,
  type KitItem,
} from '@/lib/kit/kit';

// Your own checklist. It is stored only on this device and is not part of the product showcase below.
export default function MyKit() {
  const [items, setItems] = useState<KitItem[]>([]);
  const [usable, setUsable] = useState(true);
  const [label, setLabel] = useState('');
  const [expiry, setExpiry] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const now = new Date();

  useEffect(() => {
    try {
      const parsed = parseKit(window.localStorage.getItem(LOCAL_DATA_KEYS.kit));
      if (parsed.ok) setItems(parsed.items);
      else { setUsable(false); setMessage({ text: 'Your saved kit could not be read, so changes are not being saved. Your stored data was left untouched.', error: true }); }
    } catch { setUsable(false); }
  }, []);

  const save = (next: KitItem[]): boolean => {
    try { window.localStorage.setItem(LOCAL_DATA_KEYS.kit, JSON.stringify(next)); setItems(next); return true; }
    catch { setMessage({ text: 'Browser storage is unavailable, so this change was not saved.', error: true }); return false; }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const result = addItem(items, label, expiry, recordId('note'));
    if (!result.ok) { setMessage({ text: result.error, error: true }); return; }
    if (save(result.items)) { setLabel(''); setExpiry(''); setMessage({ text: 'Item added.', error: false }); }
  };

  const addStarters = () => {
    let next = items;
    for (const starter of STARTER_LABELS) {
      const result = addItem(next, starter, '', recordId('note'));
      if (result.ok) next = result.items;
    }
    save(next);
  };

  const packed = items.filter((i) => i.packed).length;

  return (
    <section aria-labelledby="kit-title" className="nest-card space-y-3 p-5">
      <div>
        <h2 id="kit-title" className="font-display text-lg font-semibold text-slate-900 dark:text-white">My Diabetes Kit</h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">A checklist for what you carry. Saved only on this device. Dates are the ones you enter from the product label; GlucoNest does not know storage or stability limits for your products.</p>
      </div>

      {items.length === 0 ? (
        <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
          <p>Your kit is empty.</p>
          <button type="button" disabled={!usable} onClick={addStarters} className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-semibold dark:border-slate-600">Start with a general checklist</button>
        </div>
      ) : (
        <>
          <p className="text-xs text-slate-600 dark:text-slate-400" role="status">{packed} of {items.length} packed</p>
          <ul className="space-y-2">
            {items.map((item) => {
              const status = expiryStatus(item, now);
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2 dark:border-slate-700">
                  <label className="flex min-h-[40px] flex-1 items-center gap-2 text-sm text-slate-900 dark:text-white">
                    <input type="checkbox" checked={item.packed} onChange={(e) => save(setPacked(items, item.id, e.target.checked))} />
                    <span>{item.label}</span>
                  </label>
                  {item.expiry && (
                    <span className={`text-xs ${status === 'expired' ? 'font-semibold text-rose-700 dark:text-rose-300' : status === 'soon' ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'}`}>
                      {expiryText(item, now)}
                    </span>
                  )}
                  <button type="button" aria-label={`Remove ${item.label}`} onClick={() => save(removeItem(items, item.id))} className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center text-slate-500"><Trash2 size={16} aria-hidden="true" /></button>
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => save(resetPacked(items))} className="min-h-[40px] text-xs font-semibold text-nest-700 underline dark:text-nest-300">Unpack everything</button>
        </>
      )}

      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Item
          <input value={label} maxLength={MAX_LABEL_LENGTH} disabled={!usable} onChange={(e) => setLabel(e.target.value)}
            className="mt-1 block h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
        </label>
        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Date on label (optional)
          <input type="date" value={expiry} disabled={!usable} onChange={(e) => setExpiry(e.target.value)}
            className="mt-1 block h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
        </label>
        <button type="submit" disabled={!usable} className="h-10 rounded-xl bg-nest-600 px-4 text-sm font-semibold text-white hover:bg-nest-700 disabled:opacity-50">Add item</button>
      </form>
      {message && <p role={message.error ? 'alert' : 'status'} className={`text-xs ${message.error ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-800 dark:text-emerald-300'}`}>{message.text}</p>}
    </section>
  );
}
