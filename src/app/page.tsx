'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { useApp } from '@/context/AppContext';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
// Load My Day directly rather than downloading an intermediate wrapper chunk.
const MyDaySection = dynamic(() => import('@/components/dashboard/DashboardSection'), { loading: () => <SectionSkeleton label="Opening your space…" /> });
const QuickLogSection = dynamic(() => import('@/components/quicklog/QuickLogSection'), { loading: () => <SectionSkeleton label="Opening your space…" /> });
const FoodLibrarySection = dynamic(() => import('@/components/food/FoodLibrarySection'), { loading: () => <SectionSkeleton label="Opening your space…" /> });
const AboutSection = dynamic(() => import('@/components/about/AboutSection'), { loading: () => <SectionSkeleton label="Opening your space…" /> });
const FeedbackSection = dynamic(() => import('@/components/feedback/FeedbackSection'), { loading: () => <SectionSkeleton label="Opening your space…" /> });
const PrivacyDataSection = dynamic(() => import('@/components/privacy/PrivacyDataSection'), { loading: () => <SectionSkeleton label="Opening your space…" /> });
const DevicesSection = dynamic(() => import('@/components/devices/DevicesSection'), { loading: () => <SectionSkeleton label="Opening your space…" /> });
import HypoEmergencyModal from '@/components/hypo/HypoEmergencyModal';
import SectionSkeleton from '@/components/common/SectionSkeleton';
import { AlertCircle, X } from 'lucide-react';
import SectionErrorBoundary from '@/components/layout/SectionErrorBoundary';
import OnboardingDialog from '@/components/layout/OnboardingDialog';
import LocalReminderManager from '@/components/layout/LocalReminderManager';
const T1dEssentialsSection = dynamic(() => import('@/components/store/StoreSection'), { loading: () => <SectionSkeleton label="Opening T1D Essentials…" /> });
const GoToDoctorsSection = dynamic(() => import('@/components/doctors/DoctorsSection'), { loading: () => <SectionSkeleton label="Opening Our Go-To Doctors…" /> });
const LegalSection = dynamic(() => import('@/components/legal/LegalSection'), { loading: () => <SectionSkeleton label="Opening your space…" /> });
import HomeSection from '@/components/home/HomeSection';
import WorkspaceHeading from '@/components/layout/WorkspaceHeading';
const KnowledgeHub = dynamic(() => import('@/components/knowledge/KnowledgeHub'), { loading: () => <SectionSkeleton label="Opening the Knowledge Hub…" /> });

function MainContent() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { activeSection, setActiveSection, localDataError, dismissLocalDataError } = useApp();

  return (
    <div data-sidebar-collapsed={sidebarCollapsed} className={`min-h-screen flex flex-col text-[color:var(--foreground)] transition-colors ${activeSection === 'home' ? 'landing-shell' : 'workspace-shell'}`}>
      <Navbar collapsed={sidebarCollapsed} onToggleCollapsed={() => setSidebarCollapsed(current => !current)} />

      {localDataError && (
        <div className="workspace-data-warning w-full max-w-7xl mx-auto px-4 sm:px-6 pt-3">
          <div
            role="alert"
            className="flex flex-wrap items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <p className="flex-1">{localDataError}</p>
            <button
              type="button"
              onClick={() => setActiveSection('privacy')}
              className="shrink-0 rounded-lg px-2 py-1 font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
            >
              Manage backups
            </button>
            <button
              type="button"
              onClick={dismissLocalDataError}
              className="rounded-md p-1 hover:bg-amber-100 dark:hover:bg-amber-900/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
              aria-label="Dismiss local data warning"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className={activeSection === 'home' ? 'landing-main' : 'workspace-main'}>
        <SectionErrorBoundary key={activeSection} sectionName={activeSection}>
            {activeSection === 'home' ? <HomeSection /> : <WorkspaceHeading />}
            {activeSection === 'my-day' && <MyDaySection />}
            {activeSection === 'devices' && <DevicesSection />}
            {activeSection === 'privacy' && <PrivacyDataSection />}
            {activeSection === 'quick-log' && <QuickLogSection />}
            {activeSection === 'food-library' && <FoodLibrarySection />}
            {activeSection === 'knowledge-hub' && <KnowledgeHub />}
            {activeSection === 't1d-essentials' && <T1dEssentialsSection />}
            {activeSection === 'go-to-doctors' && <GoToDoctorsSection />}
            {activeSection === 'about' && <AboutSection />}
            {activeSection === 'feedback' && <FeedbackSection />}
            {activeSection === 'legal' && <LegalSection />}
        </SectionErrorBoundary>
      </main>

      <Footer />
      {['my-day', 'quick-log', 'food-library', 'devices'].includes(activeSection) && <OnboardingDialog />}
      <LocalReminderManager />

      {/* Global modals */}
      <HypoEmergencyModal />
    </div>
  );
}

export default function Page() {
  return <MainContent />;
}
