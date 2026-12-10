// Greeting copy for My Day. Supportive and neutral: it never labels management as
// good, bad, successful or failed.

export function greetingFor(date: Date): string {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function dateLine(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export const SUPPORTIVE_LINES: readonly string[] = [
  'Every day tells a different glucose story.',
  'Your records stay on this device, and they are yours to use as you choose.',
  'One day is a snapshot, not the whole picture.',
  'Notes you add today can make tomorrow’s conversations with your care team easier.',
  'Take it one reading at a time.',
  'Patterns take time to show up. There is no hurry.',
];

export function supportiveLine(date: Date): string {
  const dayNumber = Math.floor(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 86400000
  );
  return SUPPORTIVE_LINES[dayNumber % SUPPORTIVE_LINES.length];
}
