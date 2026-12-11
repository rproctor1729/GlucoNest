// Glucose Intelligence: deterministic, explainable observations about recorded readings.
// Insights describe what was recorded. They never advise on insulin, food or treatment.

export type InsightKind = 'recurring-low' | 'recurring-high' | 'variability' | 'data-gaps';

/** How consistently the pattern appeared. Describes the data, not the likelihood of a future event. */
export type EvidenceStrength = 'emerging' | 'consistent';

export interface InsightEvidence {
  /** Plain-language facts that led to this observation, so the person can check it. */
  facts: string[];
  /** Local dates (YYYY-MM-DD) on which the pattern appeared. */
  dates: string[];
}

export interface Insight {
  id: string;
  kind: InsightKind;
  title: string;
  observation: string;
  evidence: InsightEvidence;
  strength: EvidenceStrength;
}

export type InsightsStatus = 'ok' | 'insufficient';

export interface InsightsResult {
  status: InsightsStatus;
  /** Why no insights are shown, when status is 'insufficient'. */
  reason: string | null;
  insights: Insight[];
  windowDays: number;
  daysWithReadings: number;
  readingCount: number;
  /** Always shown with insights. */
  disclaimer: string;
}

export const INSIGHTS_DISCLAIMER =
  'These observations describe your recorded readings only. They are not a diagnosis, a prediction or advice about treatment. You may want to talk them through with your care team.';
