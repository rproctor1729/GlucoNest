'use client';

import { useApp } from '@/context/AppContext';
import { NavigationSection } from '@/types';

const headings: Partial<Record<NavigationSection, { title: string; description?: string }>> = {
  'my-day': { title: 'My Day' },
  'quick-log': { title: 'Quick Log', description: 'Record a glucose check, meal, insulin or activity.' },
  devices: { title: 'Devices & Insights', description: 'Manage data sources, explore readings and prepare a doctor report.' },
  privacy: { title: 'Privacy & Data', description: 'Back up, restore or delete the records stored in this browser.' },
  't1d-essentials': { title: 'T1D Essentials' },
  'go-to-doctors': { title: 'Our Go-To Doctors' },
  about: { title: 'About GlucoNest' },
  feedback: { title: 'Feedback' },
  legal: { title: 'Privacy & terms' },
};

export default function WorkspaceHeading() {
  const { activeSection } = useApp();
  const heading = headings[activeSection];
  if (!heading) return null;
  return (
    <div className="workspace-heading print:hidden">
      <div>
        <h1>{heading.title}</h1>
        {heading.description && <p className="workspace-description">{heading.description}</p>}
      </div>
    </div>
  );
}
