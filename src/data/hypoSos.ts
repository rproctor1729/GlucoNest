// Hypo SOS content. All emergency wording and thresholds live here so a clinician
// can review one file. NOTHING below has been clinically reviewed yet: it must not
// be released publicly until a qualified clinician has signed it off and the
// status below is updated by that reviewer.

export interface ClinicalReview {
  status: 'pending' | 'reviewed';
  reviewer?: string;
  reviewedOn?: string;
}

export const HYPO_SOS_REVIEW: ClinicalReview = { status: 'pending' };

// Fail closed: a status flag alone is not a clinical sign-off.
export function isHypoSosApproved(review: ClinicalReview = HYPO_SOS_REVIEW): boolean {
  if (review.status !== 'reviewed' || !review.reviewer?.trim() || !review.reviewedOn) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(review.reviewedOn)) return false;
  const date = new Date(review.reviewedOn);
  return Number.isFinite(date.getTime()) && date.getTime() <= Date.now() && date.toISOString().slice(0, 10) === review.reviewedOn;
}

export const HYPO_SOS_REVIEW_NOTICE =
  'This emergency guidance is awaiting review by a qualified clinician. Always follow your own care plan and your care team’s advice.';

export const HYPO_TIMER_MINUTES = 15;
export const HYPO_LOW_MGDL = 70;
export const HYPO_LOW_MMOL = 3.9;
export const EMERGENCY_NUMBER = '112';

// Generic categories only. No brand names or fixed quantities: carbohydrate content
// has not been verified per product, so the amount is left to the person's care plan
// and the pack label.
export const FAST_CARB_OPTIONS = [
  { id: 'glucose', name: 'Glucose tablets or gel', icon: '⚡', tag: 'Direct glucose' },
  { id: 'drink', name: 'Fruit juice or a regular (not diet) sugary drink', icon: '🧃', tag: 'Fast absorb' },
  { id: 'sugar', name: 'Sugar or honey', icon: '🥄', tag: 'Household quick' },
] as const;

export const FAST_CARB_AMOUNT_NOTE =
  'Take the amount in your care plan. If you are unsure, check the carbohydrate content on the pack label.';

export const SEVERE_SIGNS = [
  'Unconscious or cannot be woken',
  'Seizure or convulsions',
  'Cannot swallow safely or cannot follow instructions',
] as const;

export const SEVERE_ACTIONS = [
  'Do not put food or drink in their mouth.',
  'Call emergency services now and say the person has type 1 diabetes.',
  'Place them on their side. Stay with them until help arrives.',
  'Give glucagon only if it was prescribed for them and you have been shown how to use it.',
] as const;

export const TIMER_LIMITS_NOTE =
  'This timer runs in your browser. It may not sound or vibrate if the browser is closed, the page is suspended, or the phone is locked. Set a phone alarm as a backup and keep this screen open if you can.';
