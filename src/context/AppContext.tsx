'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  NavigationSection,
  GlucoseUnit,
  GlucoseReading,
  MealLogEntry,
  InsulinLogEntry,
  ActivityLogEntry,
  NoteLogEntry,
  CommunityFeedback,
  MealItemSelection,
} from '../types';
import {
  isActivityLogEntry,
  isArrayOf,
  isCommunityFeedback,
  isInsulinLogEntry,
  isManualGlucoseReading,
  isNoteLogEntry,
  MAX_NOTE_LENGTH,
  isMealLogEntry,
  LOCAL_DATA_KEYS,
  LocalDataBackup,
  mergeRecordsById,
  replaceDemoRecords,
} from '../lib/localData';
import { isQuestionList, type AppointmentQuestion } from '../lib/appointment/prep';
import { isKitList, type KitItem } from '../lib/kit/kit';
import { isBackupTargetRange, type BackupExtras } from '../lib/backup/backupFormat';
import { APP_LANGUAGES, type AppLanguage } from '../lib/i18n';
import { sectionFromHash } from '../lib/navigation';
import type { TeamMember } from '../data/teamMembers';
import { recordId } from '../utils/recordId';
import { getLatestReading } from '../utils/latestReading';
import { mockGlucoseReadings } from '../data/mockGlucose';
import { initialMockMeals } from '../data/mockMeals';
import { initialMockInsulin } from '../data/mockInsulin';
import {
  fetchNightscoutReadingsDetailedWithRetry,
  NightscoutConfig,
  NightscoutDiagnostics,
  NightscoutError,
} from '../lib/integrations/nightscout';

// Sample activity shown in demo mode. Built on demand so its timestamp is fresh.
function makeDemoActivity(): ActivityLogEntry {
  return {
    id: 'act-01',
    timestamp: new Date(Date.now() - 4.5 * 3600 * 1000).toISOString(),
    type: 'walk',
    durationMinutes: 25,
    intensity: 'light',
    notes: 'Brisk evening neighborhood walk after tea',
    isDemo: true,
  };
}

export type GlucoseDataSource = 'demo' | 'manual' | 'nightscout';
export type DataConnectionStatus = 'disconnected' | 'fetching' | 'connected' | 'error';

export type QuickLogRequestKind = 'meal' | 'insulin' | 'glucose' | 'activity';
/** `editId` asks Quick Log to open an existing meal or insulin entry for editing. */
export interface QuickLogRequest { kind: QuickLogRequestKind; editId?: string }

interface AppContextType {
  teamMembers: readonly TeamMember[];
  // Navigation
  activeSection: NavigationSection;
  setActiveSection: (sec: NavigationSection) => void;
  // Which view is open inside My Day (today, insights or the doctor report).

  // Preferences
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  toggleDarkMode: () => void;
  glucoseUnit: GlucoseUnit;
  setGlucoseUnit: (unit: GlucoseUnit) => void;
  toggleGlucoseUnit: () => void;
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  targetRange: { low: number; high: number };
  largeText: boolean;
  toggleLargeText: () => void;
  saveTargetRange: (low: number, high: number) => boolean;
  onboardingComplete: boolean;
  completeOnboarding: (preferences: {
    language: AppLanguage;
    glucoseUnit: GlucoseUnit;
    targetRange: { low: number; high: number };
    connectDataSource: boolean;
  }) => boolean;

  // Readings
  readings: GlucoseReading[];
  manualReadings: GlucoseReading[];
  deleteManualReading: (id: string) => boolean;
  /** Personal notes and sensor-change records shown in the My Diabetes Timeline. */
  notes: NoteLogEntry[];
  addNote: (note: Omit<NoteLogEntry, 'id' | 'isDemo'>) => boolean;
  updateNote: (id: string, fields: Partial<Pick<NoteLogEntry, 'timestamp' | 'category' | 'content'>>) => boolean;
  deleteNote: (id: string) => boolean;
  appointmentQuestions: AppointmentQuestion[];
  kitItems: KitItem[];
  appointmentQuestionsEditable: boolean;
  kitEditable: boolean;
  saveAppointmentQuestions: (questions: AppointmentQuestion[]) => boolean;
  saveKitItems: (items: KitItem[]) => boolean;
  importManualReadings: (readings: GlucoseReading[]) => { imported: number; skipped: number } | null;
  currentReading: GlucoseReading | null;
  addReading: (reading: GlucoseReading) => boolean;
  dataSource: GlucoseDataSource;
  connectionStatus: DataConnectionStatus;
  isNightscoutConnected: boolean;
  nightscoutUrl: string;
  lastSuccessfulFetch: string | null;
  connectionError: string | null;
  /** Counts of entries set aside by the most recent successful Nightscout fetch. */
  nightscoutDiagnostics: NightscoutDiagnostics | null;
  connectNightscout: (config: NightscoutConfig) => Promise<void>;
  refreshNightscout: () => Promise<void>;
  disconnectNightscout: () => void;

  // Meal Logs
  meals: MealLogEntry[];
  addMealLog: (meal: Omit<MealLogEntry, 'id'>) => boolean;
  updateMealLog: (id: string, meal: Partial<MealLogEntry>) => boolean;
  deleteMealLog: (id: string) => boolean;

  // Insulin Logs
  insulinLogs: InsulinLogEntry[];
  addInsulinLog: (entry: Omit<InsulinLogEntry, 'id'>) => boolean;
  updateInsulinLog: (id: string, entry: Partial<InsulinLogEntry>) => boolean;
  deleteInsulinLog: (id: string) => boolean;

  // Activity & Notes
  activityLogs: ActivityLogEntry[];
  addActivityLog: (act: Omit<ActivityLogEntry, 'id'>) => boolean;
  deleteActivityLog: (id: string) => boolean;

  // Active Food Library Meal Plate
  mealPlate: MealItemSelection[];
  addToMealPlate: (item: MealItemSelection) => void;
  updateMealPlateItem: (foodId: string, servings: number) => void;
  removeFromMealPlate: (foodId: string) => void;
  clearMealPlate: () => void;

  // Community Feedback
  feedbackList: CommunityFeedback[];
  submitFeedback: (feedback: Omit<CommunityFeedback, 'id' | 'submittedAt'>) => boolean;

  // Modals
  isHypoModalOpen: boolean;
  setIsHypoModalOpen: (open: boolean) => void;
  triggerHypoEmergency: () => void;
  isOneTapModalOpen: boolean;
  setIsOneTapModalOpen: (open: boolean) => void;
  /** Asks Quick Log to open a new-entry form of this type (used by My Day shortcuts). Not persisted. */
  quickLogRequest: QuickLogRequest | null;
  requestQuickLog: (kind: QuickLogRequestKind, editId?: string) => void;
  clearQuickLogRequest: () => void;


  // Demo Reset
  resetDemoData: () => void;

  // Local data safety
  localDataError: string | null;
  dismissLocalDataError: () => void;
  importLocalDataBackup: (backup: LocalDataBackup, incomingNotes?: NoteLogEntry[], extras?: BackupExtras, restoreRange?: boolean) => void;
  /** Removes every personal record and personal setting from this browser. Returns false if storage failed. */
  deleteAllPersonalData: () => boolean;
}

const AppContext = createContext<AppContextType | undefined>(undefined);
const TRACKED_COLLECTION_KEYS: readonly string[] = [
  LOCAL_DATA_KEYS.readings, LOCAL_DATA_KEYS.meals, LOCAL_DATA_KEYS.insulin,
  LOCAL_DATA_KEYS.activity, LOCAL_DATA_KEYS.feedback, LOCAL_DATA_KEYS.notes,
  LOCAL_DATA_KEYS.appointmentQuestions, LOCAL_DATA_KEYS.kit, 'gluconest_target_range',
];

function readPreference<T extends string>(key: string, choices: readonly T[]): T | null {
  const raw = window.localStorage.getItem(key);
  return choices.find(choice => raw === choice || raw === JSON.stringify(choice)) ?? null;
}

// A successful write is visible to the next handler even before React renders.
function useCollection<T>(initial: T[] | (() => T[])) {
  const [items, setItems] = useState(initial);
  const latest = useRef(items);
  const replace = useCallback((next: T[]) => {
    latest.current = next;
    setItems(next);
  }, []);
  return [items, replace, latest] as const;
}

export function AppProvider({ children, teamMembers = [] }: { children: React.ReactNode; teamMembers?: readonly TeamMember[] }) {
  // Navigation
  const [activeSection, setActiveSectionState] = useState<NavigationSection>('home');
  const setActiveSection = useCallback((section: NavigationSection) => {
    // Old ids (insights, report) open the combined devices & insights page.
    const isDoctorReport = section === 'report';
    const isInsights = section === 'insights';
    const target: NavigationSection = (isDoctorReport || isInsights) ? 'devices' : section;
    setActiveSectionState(target);
    const hash = isDoctorReport ? '#devices#doctor-report' : isInsights ? '#devices#insights-overview' : `#${target}`;
    if (window.location.hash !== hash) {
      window.history.pushState(null, '', hash);
      if (!isDoctorReport && !isInsights) window.dispatchEvent(new window.Event('hashchange'));
    }
    if (!isDoctorReport && !isInsights) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else if (window.location.hash === hash) {
      // The device page handles scrolling after it actually mounts, including when already open.
      window.dispatchEvent(new window.Event('hashchange'));
    }
  }, []);

  useEffect(() => {
    const restoreSection = () => {
      if (window.location.hash === '#learn-community') {
        window.history.replaceState(window.history.state, '', '#knowledge-hub');
      }
      const hash = window.location.hash;
      const section = sectionFromHash(hash);
      if (section) {
        setActiveSectionState(section);
      }
      else if (!window.location.hash) setActiveSectionState('home');
    };
    restoreSection();
    window.addEventListener('popstate', restoreSection);
    window.addEventListener('hashchange', restoreSection);
    return () => {
      window.removeEventListener('popstate', restoreSection);
      window.removeEventListener('hashchange', restoreSection);
    };
  }, []);

  // Preferences
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [glucoseUnit, setGlucoseUnit] = useState<GlucoseUnit>('mg/dL');
  const [language, setLanguageState] = useState<AppLanguage>('en');
  const [targetRange, setTargetRange] = useState({ low: 70, high: 180 });
  const [largeText, setLargeText] = useState(false);
  const [onboardingComplete, setOnboardingComplete] = useState(true);

  // Readings & Logs
  const [demoReadings, setDemoReadings] = useState<GlucoseReading[]>(mockGlucoseReadings);
  const [manualReadings, setManualReadings, latestManualReadings] = useCollection<GlucoseReading>([]);
  const [nightscoutReadings, setNightscoutReadings] = useState<GlucoseReading[]>([]);
  const [nightscoutCredentials, setNightscoutCredentials] = useState<NightscoutConfig | null>(null);
  const [nightscoutUrl, setNightscoutUrl] = useState('');
  const [dataSource, setDataSource] = useState<GlucoseDataSource>('demo');
  const [connectionStatus, setConnectionStatus] = useState<DataConnectionStatus>('disconnected');
  const [lastSuccessfulFetch, setLastSuccessfulFetch] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [nightscoutDiagnostics, setNightscoutDiagnostics] = useState<NightscoutDiagnostics | null>(null);
  const fetchSequence = useRef(0);
  const fetchInProgress = useRef(false);
  const nightscoutAbort = useRef<AbortController | null>(null);

  useEffect(() => () => nightscoutAbort.current?.abort(), []);
  const [meals, setMeals, latestMeals] = useCollection<MealLogEntry>(initialMockMeals);
  const [insulinLogs, setInsulinLogs, latestInsulinLogs] = useCollection<InsulinLogEntry>(initialMockInsulin);
  const [activityLogs, setActivityLogs, latestActivityLogs] = useCollection<ActivityLogEntry>(() => [makeDemoActivity()]);

  // Active Food Library Meal Plate Builder
  const [mealPlate, setMealPlate] = useState<MealItemSelection[]>([]);

  // Community Feedback
  const [feedbackList, setFeedbackList, latestFeedbackList] = useCollection<CommunityFeedback>([]);
  const [notes, setNotes, latestNotes] = useCollection<NoteLogEntry>([]);
  const [appointmentQuestions, setAppointmentQuestions, latestQuestions] = useCollection<AppointmentQuestion>([]);
  const [kitItems, setKitItems, latestKitItems] = useCollection<KitItem>([]);
  const [localDataError, setLocalDataError] = useState<string | null>(null);
  const blockedLocalDataKeys = useRef(new Set<string>());
  // Compare against the raw values this tab actually loaded or successfully saved.
  // A stale tab must not replace an entire health-record collection with an old snapshot.
  const collectionSnapshots = useRef(new Map<string, string | null>());

  const conflictMessage = 'Saved records changed in another tab or window. Your edit was not saved. Copy your draft somewhere safe, reload this page, then try again.';

  // Modals
  const [isHypoModalOpen, setIsHypoModalOpen] = useState(false);
  const [isOneTapModalOpen, setIsOneTapModalOpen] = useState(false);
  useEffect(() => { if (activeSection !== 'my-day') setIsOneTapModalOpen(false); }, [activeSection]);
  const [quickLogRequest, setQuickLogRequest] = useState<QuickLogRequest | null>(null);
  const requestQuickLog = useCallback((kind: QuickLogRequestKind, editId?: string) => setQuickLogRequest({ kind, editId }), []);
  const clearQuickLogRequest = useCallback(() => setQuickLogRequest(null), []);

  const persistLocalValue = useCallback((key: string, value: unknown): boolean => {
    if (blockedLocalDataKeys.current.has(key)) {
      setLocalDataError(
        'This collection has invalid saved data and was not overwritten. Export other available records or import a backup to replace the invalid collection.'
      );
      return false;
    }

    try {
      if (TRACKED_COLLECTION_KEYS.includes(key) &&
          (!collectionSnapshots.current.has(key) || window.localStorage.getItem(key) !== collectionSnapshots.current.get(key))) {
        setLocalDataError(conflictMessage);
        return false;
      }
      const serialized = JSON.stringify(value);
      window.localStorage.setItem(key, serialized);
      if (collectionSnapshots.current.has(key)) collectionSnapshots.current.set(key, serialized);
      return true;
    } catch (error) {
      console.error(`Unable to save local data for "${key}".`, error);
      setLocalDataError(
        'A change could not be saved in this browser. It may be lost when you leave or refresh. Export a backup if the data is still visible.'
      );
      return false;
    }
  }, []);

  // Client-side initialization from localStorage
  useEffect(() => {
    const invalidCollections: string[] = [];
    try {
      const storedTheme = window.localStorage.getItem('gluconest_dark');
      if (storedTheme === 'true' || storedTheme === 'false') {
        setDarkMode(storedTheme === 'true');
      } else if (storedTheme === null && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        setDarkMode(true);
      }

      const storedUnit = readPreference<GlucoseUnit>('gluconest_unit', ['mg/dL', 'mmol/L']);
      if (storedUnit) {
        setGlucoseUnit(storedUnit);
      }

      setLargeText(window.localStorage.getItem('gluconest_large_text') === 'true');

      const storedLanguage = readPreference('gluconest_language', APP_LANGUAGES.map(item => item.code));
      if (storedLanguage) {
        setLanguageState(storedLanguage);
      }

      const storedTargetRange = window.localStorage.getItem('gluconest_target_range');
      collectionSnapshots.current.set('gluconest_target_range', storedTargetRange);
      if (storedTargetRange) {
        try {
          const parsed: unknown = JSON.parse(storedTargetRange);
          if (
            typeof parsed === 'object' &&
            parsed !== null &&
            'low' in parsed &&
            'high' in parsed &&
            typeof parsed.low === 'number' &&
            typeof parsed.high === 'number' &&
            Number.isFinite(parsed.low) &&
            Number.isFinite(parsed.high) &&
            parsed.low >= 20 &&
            parsed.high <= 400 &&
            parsed.low < parsed.high
          ) {
            setTargetRange({ low: parsed.low, high: parsed.high });
          }
        } catch (error) {
          console.error('Unable to read the saved target range.', error);
        }
      }

      const loadCollection = <T,>(
        key: string,
        label: string,
        validator: (value: unknown) => value is T[],
        setCollection: (value: T[]) => void
      ) => {
        const stored = window.localStorage.getItem(key);
        collectionSnapshots.current.set(key, stored);
        if (stored === null) return;
        try {
          const parsed: unknown = JSON.parse(stored);
          if (validator(parsed)) {
            setCollection(parsed);
          } else {
            setCollection([]);
            blockedLocalDataKeys.current.add(key);
            invalidCollections.push(label);
          }
        } catch {
          setCollection([]);
          blockedLocalDataKeys.current.add(key);
          invalidCollections.push(label);
        }
      };

      loadCollection<MealLogEntry>(LOCAL_DATA_KEYS.meals, 'meal', (value): value is MealLogEntry[] => isArrayOf(value, isMealLogEntry), (items) =>
        setMeals([...items.filter((m) => !m.isDemo), ...initialMockMeals])
      );
      loadCollection<InsulinLogEntry>(LOCAL_DATA_KEYS.insulin, 'insulin', (value): value is InsulinLogEntry[] => isArrayOf(value, isInsulinLogEntry), (items) =>
        setInsulinLogs([...items.filter((i) => !i.isDemo), ...initialMockInsulin])
      );
      loadCollection<ActivityLogEntry>(LOCAL_DATA_KEYS.activity, 'activity', (value): value is ActivityLogEntry[] => isArrayOf(value, isActivityLogEntry), (items) =>
        setActivityLogs([...items.filter((a) => !a.isDemo), makeDemoActivity()])
      );
      loadCollection(
        LOCAL_DATA_KEYS.readings,
        'glucose reading',
        (value): value is GlucoseReading[] => isArrayOf(value, isManualGlucoseReading),
        (storedReadings) => {
          setManualReadings([...storedReadings].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)));
          if (storedReadings.length > 0) setDataSource('manual');
        }
      );
      loadCollection<CommunityFeedback>(LOCAL_DATA_KEYS.feedback, 'feedback', (value): value is CommunityFeedback[] => isArrayOf(value, isCommunityFeedback), setFeedbackList);
      loadCollection<NoteLogEntry>(LOCAL_DATA_KEYS.notes, 'note', (value): value is NoteLogEntry[] => isArrayOf(value, isNoteLogEntry), (items) =>
        setNotes([...items].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)))
      );

      loadCollection(LOCAL_DATA_KEYS.appointmentQuestions, 'appointment questions', isQuestionList, setAppointmentQuestions);
      loadCollection(LOCAL_DATA_KEYS.kit, 'kit', isKitList, setKitItems);

      // Display preferences and previously saved records do not imply acceptance of
      // the onboarding notice. Only an explicitly completed onboarding is sufficient.
      setOnboardingComplete(window.localStorage.getItem('gluconest_onboarding_complete') === 'true');
    } catch (error) {
      console.error('Unable to read local data from this browser.', error);
      setLocalDataError(
        'This browser could not read saved data. Check browser storage permissions; saved records have not been intentionally deleted.'
      );
    }

    setPreferencesLoaded(true);
    if (invalidCollections.length > 0) {
      const labels = invalidCollections.join(', ');
      console.error(`Invalid saved ${labels} data was not loaded.`);
      setLocalDataError(
        `Some saved ${labels} data could not be read because it was invalid. Those records were left in browser storage, but were not loaded. Export other available records before clearing browser data.`
      );
    }
  }, [persistLocalValue, setMeals, setInsulinLogs, setActivityLogs, setManualReadings, setFeedbackList, setNotes, setAppointmentQuestions, setKitItems]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (!preferencesLoaded) return;
    document.documentElement.classList.toggle('large-text', largeText);
    persistLocalValue('gluconest_large_text', largeText);
  }, [largeText, preferencesLoaded, persistLocalValue]);

  // Sync dark mode class with HTML
  useEffect(() => {
    if (!preferencesLoaded) return;
    if (darkMode) {
      document.documentElement.classList.add('dark');
      persistLocalValue('gluconest_dark', true);
    } else {
      document.documentElement.classList.remove('dark');
      persistLocalValue('gluconest_dark', false);
    }
  }, [darkMode, preferencesLoaded, persistLocalValue]);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);
  const toggleLargeText = () => setLargeText((previous) => !previous);

  const saveTargetRange = (low: number, high: number) => {
    if (!Number.isFinite(low) || !Number.isFinite(high) || low < 20 || high > 400 || low >= high) {
      return false;
    }
    if (!persistLocalValue('gluconest_target_range', { low, high })) return false;
    setTargetRange({ low, high });
    return true;
  };

  const toggleGlucoseUnit = () => {
    const next = glucoseUnit === 'mg/dL' ? 'mmol/L' : 'mg/dL';
    if (persistLocalValue('gluconest_unit', next)) setGlucoseUnit(next);
  };

  const setLanguage = (nextLanguage: AppLanguage) => {
    if (persistLocalValue('gluconest_language', nextLanguage)) {
      setLanguageState(nextLanguage);
    }
  };

  const completeOnboarding = (preferences: {
    language: AppLanguage;
    glucoseUnit: GlucoseUnit;
    targetRange: { low: number; high: number };
    connectDataSource: boolean;
  }) => {
    if (!isBackupTargetRange(preferences.targetRange)) return false;
    // Write acknowledgement last and only after the preceding saves succeeded.
    const saved = persistLocalValue('gluconest_language', preferences.language) &&
      persistLocalValue('gluconest_unit', preferences.glucoseUnit) &&
      persistLocalValue('gluconest_target_range', preferences.targetRange) &&
      persistLocalValue('gluconest_onboarding_complete', true);
    if (!saved) return false;

    setLanguageState(preferences.language);
    setGlucoseUnit(preferences.glucoseUnit);
    setTargetRange(preferences.targetRange);
    setOnboardingComplete(true);
    if (preferences.connectDataSource) setActiveSection('devices');
    return true;
  };

  const readings = dataSource === 'nightscout'
    ? nightscoutReadings
    : dataSource === 'manual'
      ? manualReadings
      : demoReadings;
  const usableReadings = React.useMemo(() => dataSource === 'demo' ? readings : readings.filter(reading =>
    Number.isFinite(reading.value) && reading.value >= 20 && reading.value <= 600 &&
    Number.isFinite(Date.parse(reading.timestamp)) && Date.parse(reading.timestamp) <= Date.now()
  ), [dataSource, readings]);
  const currentReading = getLatestReading(usableReadings);

  const addReading = (reading: GlucoseReading): boolean => {
    if (reading.source === 'manual') {
      const record = { ...reading, id: reading.id ?? recordId('g-manual'), isDemo: false };
      if (!isManualGlucoseReading(record) || record.value < 20 || record.value > 600 || Date.parse(record.timestamp) > Date.now()) {
        setLocalDataError('Enter a valid glucose value and a timestamp that is not in the future.');
        return false;
      }
      const updated = [
        ...latestManualReadings.current,
        record,
      ].sort((first, second) => Date.parse(first.timestamp) - Date.parse(second.timestamp));
      if (!persistLocalValue(LOCAL_DATA_KEYS.readings, updated)) return false;
      setManualReadings(updated);
      if (dataSource !== 'nightscout') setDataSource('manual');
      return true;
    }
    setDemoReadings((previous) => [
      ...previous,
      reading,
    ]);
    return true;
  };

  const deleteManualReading = (id: string): boolean => {
    const updated = latestManualReadings.current.filter(reading => (reading.id ?? reading.timestamp) !== id);
    if (!persistLocalValue(LOCAL_DATA_KEYS.readings, updated)) return false;
    setManualReadings(updated);
    return true;
  };

  const importManualReadings = (incoming: GlucoseReading[]) => {
    const existing = new Set(
      latestManualReadings.current.map((reading) => `${Date.parse(reading.timestamp)}:${reading.value}`)
    );
    const additions = incoming.filter((reading) => {
      if (!isManualGlucoseReading({ ...reading, source: 'manual', isDemo: false }) || reading.value < 20 || reading.value > 600 || Date.parse(reading.timestamp) > Date.now()) return false;
      const signature = `${Date.parse(reading.timestamp)}:${reading.value}`;
      if (existing.has(signature)) return false;
      existing.add(signature);
      return true;
    }).map((reading) => ({ ...reading, source: 'manual' as const, isDemo: false }));
    const updated = [...latestManualReadings.current, ...additions]
      .sort((first, second) => Date.parse(first.timestamp) - Date.parse(second.timestamp));
    if (!persistLocalValue(LOCAL_DATA_KEYS.readings, updated)) return null;
    setManualReadings(updated);
    if (additions.length > 0 && dataSource !== 'nightscout') setDataSource('manual');
    return { imported: additions.length, skipped: incoming.length - additions.length };
  };

  const runNightscoutFetch = useCallback(async (config: NightscoutConfig) => {
    if (fetchInProgress.current) return;
    const requestId = ++fetchSequence.current;
    fetchInProgress.current = true;
    const controller = new AbortController();
    nightscoutAbort.current = controller;
    setConnectionStatus('fetching');
    setConnectionError(null);

    try {
      const { readings: fetchedReadings, diagnostics } = await fetchNightscoutReadingsDetailedWithRetry(config, controller.signal);
      if (requestId !== fetchSequence.current) return;
      setNightscoutReadings(fetchedReadings);
      setNightscoutDiagnostics(diagnostics);
      setDataSource('nightscout');
      setConnectionError(null);
      setConnectionStatus('connected');
      setLastSuccessfulFetch(new Date().toISOString());
    } catch (error) {
      if (requestId !== fetchSequence.current) return;
      setConnectionError(
        error instanceof NightscoutError
          ? error.message
          : 'Nightscout could not be reached. Check the URL and read access, then try again.'
      );
      setConnectionStatus('error');
    } finally {
      if (requestId === fetchSequence.current) {
        fetchInProgress.current = false;
        nightscoutAbort.current = null;
      }
    }
  }, []);

  const connectNightscout = useCallback(async (config: NightscoutConfig) => {
    if (fetchInProgress.current) {
      setConnectionError('A Nightscout request is already in progress. Wait for it to finish or cancel it.');
      return;
    }
    setNightscoutCredentials(config);
    setNightscoutUrl(config.url.trim());
    await runNightscoutFetch(config);
  }, [runNightscoutFetch]);

  const refreshNightscout = useCallback(async () => {
    if (!nightscoutCredentials) return;
    await runNightscoutFetch(nightscoutCredentials);
  }, [nightscoutCredentials, runNightscoutFetch]);

  const disconnectNightscout = useCallback(() => {
    fetchSequence.current += 1;
    nightscoutAbort.current?.abort();
    nightscoutAbort.current = null;
    fetchInProgress.current = false;
    setNightscoutCredentials(null);
    setNightscoutReadings([]);
    setNightscoutUrl('');
    setDataSource(latestManualReadings.current.length > 0 ? 'manual' : 'demo');
    setConnectionStatus('disconnected');
    setLastSuccessfulFetch(null);
    setConnectionError(null);
    setNightscoutDiagnostics(null);
  }, [latestManualReadings]);

  const isNightscoutConnected = dataSource === 'nightscout';

  useEffect(() => {
    if (!isNightscoutConnected || !nightscoutCredentials) return;
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refreshNightscout();
    };
    const interval = window.setInterval(refreshWhenVisible, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [isNightscoutConnected, nightscoutCredentials, refreshNightscout]);

  // Meal management
  const addMealLog = (meal: Omit<MealLogEntry, 'id'>): boolean => {
    const newEntry: MealLogEntry = {
      ...meal,
      id: recordId('meal'),
      isDemo: false,
    };
    const updated = [newEntry, ...latestMeals.current];
    if (!persistLocalValue(LOCAL_DATA_KEYS.meals, updated.filter((m) => !m.isDemo))) return false;
    setMeals(updated);
    return true;
  };

  const updateMealLog = (id: string, updatedFields: Partial<MealLogEntry>): boolean => {
    const updated = latestMeals.current.map((m) => (m.id === id ? { ...m, ...updatedFields } : m));
    if (!persistLocalValue(LOCAL_DATA_KEYS.meals, updated.filter((m) => !m.isDemo))) return false;
    setMeals(updated);
    return true;
  };

  const deleteMealLog = (id: string): boolean => {
    const updated = latestMeals.current.filter((m) => m.id !== id);
    if (!persistLocalValue(LOCAL_DATA_KEYS.meals, updated.filter((m) => !m.isDemo))) return false;
    setMeals(updated);
    return true;
  };

  // Insulin management
  const addInsulinLog = (entry: Omit<InsulinLogEntry, 'id'>): boolean => {
    const newEntry: InsulinLogEntry = {
      ...entry,
      id: recordId('ins'),
      isDemo: false,
    };
    const updated = [newEntry, ...latestInsulinLogs.current];
    if (!persistLocalValue(LOCAL_DATA_KEYS.insulin, updated.filter((i) => !i.isDemo))) return false;
    setInsulinLogs(updated);
    return true;
  };

  const updateInsulinLog = (id: string, updatedFields: Partial<InsulinLogEntry>): boolean => {
    const updated = latestInsulinLogs.current.map((i) => (i.id === id ? { ...i, ...updatedFields } : i));
    if (!persistLocalValue(LOCAL_DATA_KEYS.insulin, updated.filter((i) => !i.isDemo))) return false;
    setInsulinLogs(updated);
    return true;
  };

  const deleteInsulinLog = (id: string): boolean => {
    const updated = latestInsulinLogs.current.filter((i) => i.id !== id);
    if (!persistLocalValue(LOCAL_DATA_KEYS.insulin, updated.filter((i) => !i.isDemo))) return false;
    setInsulinLogs(updated);
    return true;
  };

  // Activity management
  const addActivityLog = (act: Omit<ActivityLogEntry, 'id'>): boolean => {
    const newEntry: ActivityLogEntry = {
      ...act,
      id: recordId('act'),
      isDemo: false,
    };
    const updated = [newEntry, ...latestActivityLogs.current];
    if (!persistLocalValue(LOCAL_DATA_KEYS.activity, updated.filter((a) => !a.isDemo))) return false;
    setActivityLogs(updated);
    return true;
  };

  const deleteActivityLog = (id: string): boolean => {
    const updated = latestActivityLogs.current.filter((a) => a.id !== id);
    if (!persistLocalValue(LOCAL_DATA_KEYS.activity, updated.filter((a) => !a.isDemo))) return false;
    setActivityLogs(updated);
    return true;
  };

  // Personal notes (including sensor changes). Stored only on this device.
  const sortNotes = (list: NoteLogEntry[]) =>
    [...list].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  const addNote = (note: Omit<NoteLogEntry, 'id' | 'isDemo'>): boolean => {
    const content = note.content.trim();
    if (!content || content.length > MAX_NOTE_LENGTH || !Number.isFinite(Date.parse(note.timestamp))) return false;
    const updated = sortNotes([...latestNotes.current, { ...note, content, id: recordId('note'), isDemo: false }]);
    if (!persistLocalValue(LOCAL_DATA_KEYS.notes, updated)) return false;
    setNotes(updated);
    return true;
  };

  const updateNote = (
    id: string,
    fields: Partial<Pick<NoteLogEntry, 'timestamp' | 'category' | 'content'>>
  ): boolean => {
    const content = fields.content === undefined ? undefined : fields.content.trim();
    if (content !== undefined && (!content || content.length > MAX_NOTE_LENGTH)) return false;
    if (fields.timestamp !== undefined && !Number.isFinite(Date.parse(fields.timestamp))) return false;
    const updated = sortNotes(latestNotes.current.map((n) =>
      n.id === id ? { ...n, ...fields, ...(content !== undefined ? { content } : {}) } : n
    ));
    if (!persistLocalValue(LOCAL_DATA_KEYS.notes, updated)) return false;
    setNotes(updated);
    return true;
  };

  const deleteNote = (id: string): boolean => {
    const updated = latestNotes.current.filter((n) => n.id !== id);
    if (!persistLocalValue(LOCAL_DATA_KEYS.notes, updated)) return false;
    setNotes(updated);
    return true;
  };

  // Meal Plate management
  const addToMealPlate = (item: MealItemSelection) => {
    setMealPlate((prev) => {
      const existing = prev.find((i) => i.foodId === item.foodId);
      if (existing) {
        return prev.map((i) =>
          i.foodId === item.foodId
            ? {
                ...i,
                servings: i.servings + item.servings,
                totalCarbs: Math.round((i.servings + item.servings) * i.carbsPerServing),
              }
            : i
        );
      }
      return [...prev, item];
    });
  };

  const updateMealPlateItem = (foodId: string, servings: number) => {
    if (servings <= 0) {
      removeFromMealPlate(foodId);
      return;
    }
    setMealPlate((prev) =>
      prev.map((i) =>
        i.foodId === foodId
          ? {
              ...i,
              servings,
              totalCarbs: Math.round(servings * i.carbsPerServing),
            }
          : i
      )
    );
  };

  const removeFromMealPlate = (foodId: string) => {
    setMealPlate((prev) => prev.filter((i) => i.foodId !== foodId));
  };

  const clearMealPlate = () => {
    setMealPlate([]);
  };

  // Feedback
  const submitFeedback = (fb: Omit<CommunityFeedback, 'id' | 'submittedAt'>): boolean => {
    const newFb: CommunityFeedback = {
      ...fb,
      id: recordId('fb'),
      submittedAt: new Date().toISOString(),
    };
    const updated = [newFb, ...latestFeedbackList.current];
    if (!persistLocalValue(LOCAL_DATA_KEYS.feedback, updated)) return false;
    setFeedbackList(updated);
    return true;
  };

  // Hypo trigger
  const triggerHypoEmergency = () => {
    setIsHypoModalOpen(true);
  };

  // Resets only the sample content. Anything the user logged (isDemo false) is kept.
  const resetDemoData = () => {
    setDataSource('demo');
    setDemoReadings(mockGlucoseReadings);
    const nextMeals = replaceDemoRecords(latestMeals.current, initialMockMeals);
    const nextInsulin = replaceDemoRecords(latestInsulinLogs.current, initialMockInsulin);
    const nextActivities = replaceDemoRecords(latestActivityLogs.current, [makeDemoActivity()]);
    setMeals(nextMeals);
    setInsulinLogs(nextInsulin);
    setActivityLogs(nextActivities);
  };

  const saveAppointmentQuestions = (next: AppointmentQuestion[]) => {
    if (!isQuestionList(next) || !persistLocalValue(LOCAL_DATA_KEYS.appointmentQuestions, next)) return false;
    setAppointmentQuestions(next);
    return true;
  };
  const saveKitItems = (next: KitItem[]) => {
    if (!isKitList(next) || !persistLocalValue(LOCAL_DATA_KEYS.kit, next)) return false;
    setKitItems(next);
    return true;
  };

  const importLocalDataBackup = (backup: LocalDataBackup, incomingNotes: NoteLogEntry[] = [], extras?: BackupExtras, restoreRange = false) => {
    const nextManualReadings = mergeRecordsById(
      latestManualReadings.current,
      backup.data.manualReadings
    ).sort((first, second) => Date.parse(first.timestamp) - Date.parse(second.timestamp));
    const nextMeals = mergeRecordsById(latestMeals.current, backup.data.meals);
    const nextInsulinLogs = mergeRecordsById(latestInsulinLogs.current, backup.data.insulinLogs);
    const nextActivityLogs = mergeRecordsById(latestActivityLogs.current, backup.data.activityLogs);
    const nextFeedbackList = mergeRecordsById(latestFeedbackList.current, backup.data.feedbackList);
    const nextNotes = sortNotes(mergeRecordsById(latestNotes.current, incomingNotes));
    const nextQuestions = extras ? mergeRecordsById(latestQuestions.current, extras.appointmentQuestions) : latestQuestions.current;
    const nextKit = extras ? mergeRecordsById(latestKitItems.current, extras.kit) : latestKitItems.current;
    if (extras && (!isQuestionList(nextQuestions) || !isKitList(nextKit) || !isBackupTargetRange(extras.targetRange))) {
      throw new Error('The merged questions or kit would exceed this app’s limits, or the range is invalid. Remove unwanted items before retrying; no records were changed.');
    }
    const nextCollections: ReadonlyArray<readonly [string, unknown]> = [
      [LOCAL_DATA_KEYS.readings, nextManualReadings],
      [LOCAL_DATA_KEYS.meals, nextMeals],
      [LOCAL_DATA_KEYS.insulin, nextInsulinLogs],
      [LOCAL_DATA_KEYS.activity, nextActivityLogs],
      [LOCAL_DATA_KEYS.feedback, nextFeedbackList],
      ...(incomingNotes.length ? [[LOCAL_DATA_KEYS.notes, nextNotes] as const] : []),
      ...(extras?.appointmentQuestions.length ? [[LOCAL_DATA_KEYS.appointmentQuestions, nextQuestions] as const] : []),
      ...(extras?.kit.length ? [[LOCAL_DATA_KEYS.kit, nextKit] as const] : []),
      ...(extras && restoreRange ? [['gluconest_target_range', extras.targetRange] as const] : []),
    ];
    const previousValues = new Map<string, string | null>();
    const attemptedKeys: string[] = [];
    const writtenValues = new Map<string, string>();
    // Preflight before any collection is overwritten, including when a safety-copy
    // download was awaiting encryption and another tab changed the saved data.
    for (const [key] of nextCollections) {
      if (!collectionSnapshots.current.has(key) || window.localStorage.getItem(key) !== collectionSnapshots.current.get(key)) {
        setLocalDataError(conflictMessage);
        throw new Error(conflictMessage);
      }
    }
    try {
      for (const [key] of nextCollections) {
        previousValues.set(key, window.localStorage.getItem(key));
      }
      for (const [key, value] of nextCollections) {
        if (window.localStorage.getItem(key) !== previousValues.get(key)) throw new Error(conflictMessage);
        const serialized = JSON.stringify(value);
        window.localStorage.setItem(key, serialized);
        writtenValues.set(key, serialized);
        attemptedKeys.push(key);
      }
    } catch (error) {
      let rollbackFailed = false;
      for (const key of attemptedKeys) {
        try {
          // Never roll back over a change another tab made after this write.
          if (window.localStorage.getItem(key) !== writtenValues.get(key)) {
            rollbackFailed = true;
            continue;
          }
          const previousValue = previousValues.get(key) ?? null;
          if (previousValue === null) window.localStorage.removeItem(key);
          else window.localStorage.setItem(key, previousValue);
        } catch {
          rollbackFailed = true;
        }
      }
      console.error('Unable to import the local data backup.', error);
      const message = rollbackFailed
        ? 'The backup could not be fully saved, and browser storage could not restore every previous value. Export any data still visible before leaving this page.'
        : 'The backup could not be saved because browser storage is unavailable or full. Existing records were kept.';
      setLocalDataError(message);
      throw new Error(message);
    }

    setManualReadings(nextManualReadings);
    if (dataSource !== 'nightscout' && nextManualReadings.length > 0) setDataSource('manual');
    setMeals(nextMeals);
    setInsulinLogs(nextInsulinLogs);
    setActivityLogs(nextActivityLogs);
    setFeedbackList(nextFeedbackList);
    if (incomingNotes.length) setNotes(nextNotes);
    if (extras?.appointmentQuestions.length) setAppointmentQuestions(nextQuestions);
    if (extras?.kit.length) setKitItems(nextKit);
    if (extras && restoreRange) setTargetRange(extras.targetRange);
    for (const [key] of nextCollections) {
      collectionSnapshots.current.set(key, writtenValues.get(key)!);
      blockedLocalDataKeys.current.delete(key);
    }
    setLocalDataError(null);
  };

  const dismissLocalDataError = () => setLocalDataError(null);

  // Personal data = health records, feedback, target range and reminders. Display
  // preferences (theme, language, unit, text size) are not personal data and stay.
  const deleteAllPersonalData = () => {
    const keys = [...Object.values(LOCAL_DATA_KEYS), 'gluconest_target_range', 'gluconest_local_reminders'];
    let failed = false;
    for (const key of keys) {
      try {
        window.localStorage.removeItem(key);
        if (collectionSnapshots.current.has(key)) collectionSnapshots.current.set(key, null);
      } catch (error) {
        console.error(`Unable to remove "${key}".`, error);
        failed = true;
      }
    }
    if (failed) {
      setLocalDataError('Some data could not be deleted because browser storage is unavailable. Clear this site\'s data in your browser settings.');
      return false;
    }
    // Sample content returns so the app is still explorable; it is clearly labelled as sample data.
    nightscoutAbort.current?.abort();
    setNightscoutReadings([]);
    setNightscoutCredentials(null);
    setNightscoutUrl('');
    setConnectionStatus('disconnected');
    setConnectionError(null);
    setLastSuccessfulFetch(null);
    setNightscoutDiagnostics(null);
    setManualReadings([]);
    setMeals(initialMockMeals);
    setInsulinLogs(initialMockInsulin);
    setActivityLogs([makeDemoActivity()]);
    setFeedbackList([]);
    setNotes([]);
    setAppointmentQuestions([]);
    setKitItems([]);
    setTargetRange({ low: 70, high: 180 });
    setDataSource('demo');
    blockedLocalDataKeys.current.clear();
    setLocalDataError(null);
    window.dispatchEvent(new window.Event('gluconest-reminders-updated'));
    return true;
  };

  return (
    <AppContext.Provider
      value={{
        teamMembers,
        activeSection,
        setActiveSection,
        darkMode,
        setDarkMode,
        toggleDarkMode,
        glucoseUnit,
        setGlucoseUnit,
        toggleGlucoseUnit,
        language,
        setLanguage,
        targetRange,
        largeText,
        toggleLargeText,
        onboardingComplete,
        completeOnboarding,
        saveTargetRange,
        readings: usableReadings,
        manualReadings,
        importManualReadings,
        deleteManualReading,
        notes,
        addNote,
        updateNote,
        deleteNote,
        appointmentQuestions,
        kitItems,
        appointmentQuestionsEditable: preferencesLoaded && !blockedLocalDataKeys.current.has(LOCAL_DATA_KEYS.appointmentQuestions),
        kitEditable: preferencesLoaded && !blockedLocalDataKeys.current.has(LOCAL_DATA_KEYS.kit),
        saveAppointmentQuestions,
        saveKitItems,
        currentReading,
        addReading,
        dataSource,
        connectionStatus,
        isNightscoutConnected,
        nightscoutUrl,
        lastSuccessfulFetch,
        connectionError,
        nightscoutDiagnostics,
        connectNightscout,
        refreshNightscout,
        disconnectNightscout,
        meals,
        addMealLog,
        updateMealLog,
        deleteMealLog,
        insulinLogs,
        addInsulinLog,
        updateInsulinLog,
        deleteInsulinLog,
        activityLogs,
        addActivityLog,
        deleteActivityLog,
        mealPlate,
        addToMealPlate,
        updateMealPlateItem,
        removeFromMealPlate,
        clearMealPlate,
        feedbackList,
        submitFeedback,
        isHypoModalOpen,
        setIsHypoModalOpen,
        triggerHypoEmergency,
        isOneTapModalOpen,
        setIsOneTapModalOpen,
        quickLogRequest,
        requestQuickLog,
        clearQuickLogRequest,
        resetDemoData,
        localDataError,
        dismissLocalDataError,
        importLocalDataBackup,
        deleteAllPersonalData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
