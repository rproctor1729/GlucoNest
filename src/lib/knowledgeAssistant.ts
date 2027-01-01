// Local Knowledge Assistant: finds lessons in the on-device Knowledge Hub for a question.
// It runs entirely in the browser, sends nothing anywhere, and never produces doses or
// treatment instructions. It points to existing lessons and to emergency help.

export type AssistantKind = 'emergency' | 'dose-request' | 'results' | 'none';

export interface AssistantAnswer {
  kind: AssistantKind;
  /** Lesson ids in best-first order (max 5). */
  ids: string[];
  /** Shown above the results. Always present. */
  message: string;
}

const STOPWORDS = new Set(['a', 'an', 'and', 'are', 'about', 'can', 'do', 'does', 'for', 'how', 'i', 'in', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'the', 'to', 'what', 'when', 'why', 'with', 'you', 'tell', 'explain', 'mean', 'means']);

const EMERGENCY = /\b(unconscious|unresponsive|not responding|passed out|seizure|convuls\w*|can'?t (swallow|wake)|cannot (swallow|wake)|vomiting|ketones?|dka|fruity breath|difficulty breathing|severe low)\b/i;
const DOSE = /\b(how (much|many)\b.*\b(insulin|units?)|what (dose|dosage)|\bdose\b|\bdosage\b|\bunits? (should|do|to)\b|should i (take|inject|give|bolus)|correction (dose|bolus)|change my (ratio|basal|dose))\b/i;

export const EMERGENCY_MESSAGE =
  'This may be an emergency. Get urgent medical help now (in India call 112) or use your local emergency number. Hypo SOS provides an emergency contact shortcut. GlucoNest cannot assess an emergency. The lessons below are for reading afterwards, not for use during one.';
export const DOSE_MESSAGE =
  'GlucoNest does not suggest insulin doses or changes to your plan. Your care team sets those. These lessons explain how the ideas work in general.';

function tokens(question: string): string[] {
  return question.toLowerCase().normalize('NFKD').split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/**
 * `search` is the Knowledge Hub search (query -> lesson ids, best first). It is injected so
 * this module stays pure. Each word and the whole phrase vote; earlier ranks count more.
 */
export function answerQuestion(question: string, search: (query: string) => string[]): AssistantAnswer {
  const text = question.trim().slice(0, 300);
  if (!text) return { kind: 'none', ids: [], message: 'Ask a question about type 1 diabetes, for example "What is a CGM?".' };

  const words = tokens(text);
  const scores = new Map<string, number>();
  const vote = (query: string, weight: number) => {
    search(query).slice(0, 10).forEach((id, rank) => scores.set(id, (scores.get(id) ?? 0) + weight * (10 - rank)));
  };
  if (words.length > 1) vote(words.join(' '), 3);
  for (const word of words) vote(word, 1);
  const ids = [...scores.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([id]) => id);

  if (EMERGENCY.test(text)) return { kind: 'emergency', ids, message: EMERGENCY_MESSAGE };
  if (DOSE.test(text)) return { kind: 'dose-request', ids, message: DOSE_MESSAGE };
  if (!ids.length) return { kind: 'none', ids, message: 'No lesson matched. Try fewer words, such as "low sugar", "CGM" or "carbs".' };
  return { kind: 'results', ids, message: 'These lessons may help. Answers come from the Knowledge Hub on this device, not from an AI service.' };
}
