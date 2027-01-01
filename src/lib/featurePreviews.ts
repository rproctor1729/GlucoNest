import { mockGlucoseReadings } from '../data/mockGlucose';
import { initialMockMeals } from '../data/mockMeals';
import { indianFoodDatabase } from '../data/indianFoods';
import type { GlucoseReading, IndianFoodItem, MealLogEntry } from '../types';

export interface DashboardPreviewData {
  readings: GlucoseReading[];
  meals: MealLogEntry[];
  sample: true;
}

// Public-facing previews must never access the user's personal browser storage.
export function loadDashboardPreview(): DashboardPreviewData | null {
  if (!mockGlucoseReadings.length && !initialMockMeals.length) return null;
  return { readings: mockGlucoseReadings, meals: initialMockMeals, sample: true };
}

export function loadFoodPreview(foods: readonly IndianFoodItem[] = indianFoodDatabase): IndianFoodItem | null {
  return foods[0] ?? null;
}

export function sparklinePoints(readings: readonly GlucoseReading[]): string {
  if (!readings.length) return '';
  const minute = (reading: GlucoseReading) => /^\d{2}:\d{2}$/.test(reading.timestamp)
    ? Number(reading.timestamp.slice(0, 2)) * 60 + Number(reading.timestamp.slice(3))
    : Date.parse(reading.timestamp) / 60000;
  const times = readings.map(minute);
  const start = Math.min(...times), span = Math.max(...times) - start;
  const values = readings.map(reading => reading.value);
  const low = Math.min(...values), range = Math.max(...values) - low;
  return readings.map((reading, index) => `${span ? 8 + (times[index] - start) / span * 304 : 160},${range ? 64 - (reading.value - low) / range * 48 : 40}`).join(' ');
}
