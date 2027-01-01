'use client';

import { useApp } from '@/context/AppContext';
import TeamSection from './TeamSection';

export default function AboutSection() {
  const { teamMembers } = useApp();
  if (!teamMembers.length) {
    return <section className="nest-card p-6 space-y-2">
      <h2 className="text-xl">Community stories</h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">Stories will appear here after contributors have completed them and approved their publication.</p>
    </section>;
  }
  return <TeamSection members={teamMembers} />;
}
