export interface TeamMember {
  id: string;
  firstName: string;
  tagline: string;
  role: string;
  diagnosedNote: string;
  photo?: string;
  story: {
    whoIAm: string;
    myJourney: string;
    whatHelped: string;
    adviceForNewlyDiagnosed: string;
  };
  consent: boolean;
}

// Only add complete profiles here after documented, written consent to every
// published field. Keep drafts and consent evidence outside this public repository.
// Never add names, photographs, health information or stories as placeholders.
const members: TeamMember[] = [];

function isCompleteText(value: string): boolean {
  return Boolean(value.trim()) && !/\b(?:add (?:story|tagline) here|tbd|todo|placeholder)\b|_+/i.test(value);
}

export function getPublishedMembers(entries: readonly TeamMember[] = members) {
  return entries.filter(member => member.consent === true &&
    [member.id, member.firstName, member.tagline, member.role, member.diagnosedNote,
      member.story.whoIAm, member.story.myJourney, member.story.whatHelped,
      member.story.adviceForNewlyDiagnosed].every(isCompleteText));
}
