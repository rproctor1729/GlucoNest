import type { NavigationSection } from '@/types';

export const NAVIGATION_SECTIONS: readonly NavigationSection[] = [
  // insights and report resolve to devices where they are unified.
  'home', 'my-day', 'quick-log', 'food-library',
  'knowledge-hub', 't1d-essentials', 'go-to-doctors', 'about', 'feedback', 'devices', 'privacy', 'legal',
];

/** Anchors are part of the route, so browser history and shared links work even with lazy-loaded tools. */
export type DeviceAnchor = 'insights-overview' | 'data-sources' | 'doctor-report';
export function deviceAnchorFromHash(hash: string): DeviceAnchor | null {
  switch (hash) {
    case '#insights': case '#my-day/insights': case '#devices#insights-overview': return 'insights-overview';
    case '#report': case '#my-day/report': case '#devices#doctor-report': return 'doctor-report';
    case '#devices#data-sources': return 'data-sources';
    default: return null;
  }
}

// Document anchors (including the skip link) must not change the active tool.
export function sectionFromHash(hash: string): NavigationSection | null {
  const section = hash.replace(/^#/, '');
  if (section === 'learn-community') return 'knowledge-hub';
  if (section.startsWith('knowledge-hub/')) return 'knowledge-hub';
  // Clubbed My Insights and Doctor report into the devices/sources page.
  if (deviceAnchorFromHash(hash)) {
    return 'devices';
  }
  if (section.startsWith('my-day/')) return 'my-day';
  return NAVIGATION_SECTIONS.includes(section as NavigationSection) ? section as NavigationSection : null;
}
