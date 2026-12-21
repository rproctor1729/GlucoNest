// Personal food observations: what YOUR own readings did around meals you logged.
// This describes recorded entries only. It is not a food rating, a prediction, or a cause.

export const MIN_ENTRIES = 5;
export const BEFORE_WINDOW_MIN = 30;
export const AFTER_FROM_MIN = 60;
export const AFTER_TO_MIN = 180;

export interface ResponseReading { value: number; timestamp: string; isDemo?: boolean }
export interface ResponseMeal {
  timestamp: string;
  name: string;
  isDemo?: boolean;
  items: ReadonlyArray<{ foodId?: string; name: string }>;
}

export interface FoodObservation {
  key: string;
  food: string;
  /** Logged entries that had a usable reading before and after. */
  entries: number;
  /** Logged entries of this food that could not be used (no reading before or after). */
  skipped: number;
  /** Peak reading 1 to 3 hours after minus the reading just before, in mg/dL. */
  medianChange: number;
  lowestChange: number;
  highestChange: number;
}

export function foodObservations(meals: readonly ResponseMeal[], readings: readonly ResponseReading[]): FoodObservation[] {
  const valid = readings
    .filter((r) => !r.isDemo && Number.isFinite(r.value) && r.value >= 20 && r.value <= 600 && Number.isFinite(Date.parse(r.timestamp)))
    .map((r) => ({ t: Date.parse(r.timestamp), v: r.value }))
    .sort((a, b) => a.t - b.t);
  const groups = new Map<string, { food: string; changes: number[]; skipped: number }>();

  for (const meal of meals) {
    if (meal.isDemo) continue;
    const time = Date.parse(meal.timestamp);
    if (!Number.isFinite(time)) continue;
    const before = valid.filter((r) => r.t <= time && r.t >= time - BEFORE_WINDOW_MIN * 60000).at(-1);
    const after = valid.filter((r) => r.t >= time + AFTER_FROM_MIN * 60000 && r.t <= time + AFTER_TO_MIN * 60000);
    const names = new Map((meal.items.length ? meal.items.map((i) => i.name) : [meal.name]).map((n) => [n.trim().toLowerCase(), n.trim()]));
    for (const [key, name] of names) {
      if (!key) continue;
      const group = groups.get(key) ?? { food: name, changes: [], skipped: 0 };
      if (before && after.length) group.changes.push(Math.max(...after.map((r) => r.v)) - before.v);
      else group.skipped += 1;
      groups.set(key, group);
    }
  }

  const median = (v: number[]) => {
    const s = [...v].sort((a, b) => a - b); const m = Math.floor(s.length / 2);
    return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
  };
  return [...groups.entries()]
    .filter(([, g]) => g.changes.length >= MIN_ENTRIES)
    .map(([key, g]) => ({
      key, food: g.food, entries: g.changes.length, skipped: g.skipped,
      medianChange: median(g.changes), lowestChange: Math.min(...g.changes), highestChange: Math.max(...g.changes),
    }))
    .sort((a, b) => b.entries - a.entries || a.food.localeCompare(b.food));
}

/** Plain sentence with the spread, so one number is never shown alone. */
export function describeObservation(o: FoodObservation, format: (mgdl: number) => string): string {
  const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${format(Math.abs(v))}`;
  return `Across ${o.entries} entries, the highest reading 1 to 3 hours later was typically ${signed(o.medianChange)} compared with just before (ranging from ${signed(o.lowestChange)} to ${signed(o.highestChange)}).`;
}

export const FOOD_OBSERVATION_NOTE =
  'This describes your own logged entries. Other things on those days, such as insulin timing, activity, stress or portion size, also matter, so it does not show what the food caused and does not predict your next reading.';
