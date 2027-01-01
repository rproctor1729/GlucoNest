// Appointment Companion: your own questions plus a plain list of things your records show,
// so a clinic visit starts from what you recorded. Nothing here advises treatment.

export const MAX_QUESTIONS = 30;
export const MAX_QUESTION_LENGTH = 300;

export interface AppointmentQuestion {
  id: string;
  text: string;
  createdAt: string;
}

export function isAppointmentQuestion(value: unknown): value is AppointmentQuestion {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' && v.id.length > 0 &&
    typeof v.text === 'string' && v.text.trim().length > 0 && v.text.length <= MAX_QUESTION_LENGTH &&
    typeof v.createdAt === 'string' && Number.isFinite(Date.parse(v.createdAt))
  );
}

export function isQuestionList(value: unknown): value is AppointmentQuestion[] {
  return Array.isArray(value) && value.length <= MAX_QUESTIONS &&
    value.every(isAppointmentQuestion) && new Set(value.map(q => q.id)).size === value.length;
}

/** Parse stored JSON. Invalid data yields `ok: false` so the caller never overwrites it. */
export function parseQuestions(raw: string | null): { ok: true; questions: AppointmentQuestion[] } | { ok: false } {
  if (raw === null) return { ok: true, questions: [] };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isQuestionList(parsed)) return { ok: false };
    return { ok: true, questions: parsed };
  } catch {
    return { ok: false };
  }
}

export function addQuestion(
  list: readonly AppointmentQuestion[], text: string, id: string, now: Date
): { ok: true; questions: AppointmentQuestion[] } | { ok: false; error: string } {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, error: 'Write a question first.' };
  if (trimmed.length > MAX_QUESTION_LENGTH) return { ok: false, error: `Keep questions under ${MAX_QUESTION_LENGTH} characters.` };
  if (list.length >= MAX_QUESTIONS) return { ok: false, error: `You can keep up to ${MAX_QUESTIONS} questions. Remove one to add another.` };
  if (list.some((q) => q.text.trim().toLowerCase() === trimmed.toLowerCase())) return { ok: false, error: 'That question is already on your list.' };
  return { ok: true, questions: [...list, { id, text: trimmed, createdAt: now.toISOString() }] };
}

export function removeQuestion(list: readonly AppointmentQuestion[], id: string): AppointmentQuestion[] {
  return list.filter((q) => q.id !== id);
}

export interface DiscussionInput {
  insights: ReadonlyArray<{ title: string; observation: string }>;
  insightsReason: string | null;
  notes: ReadonlyArray<{ timestamp: string; content: string; category: string }>;
  from: number;
  to: number;
  lowTreatmentCount: number;
}

export interface DiscussionPoints {
  patterns: string[];
  notes: Array<{ timestamp: string; content: string }>;
  lowTreatments: string | null;
  patternsNote: string | null;
}

export function buildDiscussionPoints(input: DiscussionInput): DiscussionPoints {
  const notes = input.notes
    .filter((n) => { const t = Date.parse(n.timestamp); return Number.isFinite(t) && t >= input.from && t <= input.to; })
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
    .map((n) => ({ timestamp: n.timestamp, content: n.content }));
  return {
    patterns: input.insights.map((i) => `${i.title}. ${i.observation}`),
    patternsNote: input.insights.length ? null : input.insightsReason,
    notes,
    lowTreatments: input.lowTreatmentCount > 0
      ? `${input.lowTreatmentCount} low treatment${input.lowTreatmentCount === 1 ? '' : 's'} logged in this period.`
      : null,
  };
}
