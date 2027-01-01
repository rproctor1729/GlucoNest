export * from './glucose';
export * from './meal';
export * from './insulin';
export * from './activity';
export * from './food';
export * from './feedback';

export type NavigationSection =
  | 'home'
  | 'my-day'
  | 'quick-log'
  | 'insights'
  | 'food-library'
  | 'knowledge-hub'
  | 't1d-essentials'
  | 'go-to-doctors'
  | 'about'
  | 'feedback'
  | 'devices'
  | 'privacy'
  | 'legal'
  | 'report';

export interface EducationalGuide {
  hubCategory?: string;
  illustration?: { src: string; alt: string };
  id: string;
  title: string;
  category: 'Emergency' | 'Daily Life' | 'Food & Carbs' | 'Clinic & Endo' | 'Technology' | 'Climate & Storage';
  readTime: string;
  summary: string;
  isEmergency?: boolean;
  references?: { label: string; url: string }[];
  checklistItems?: string[];
  bodySections: {
    heading: string;
    content: string;
  }[];
}
