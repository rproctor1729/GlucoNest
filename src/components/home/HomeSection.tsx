'use client';

import { ArrowRight } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import HeroCarousel from './HeroCarousel';
import FaqSection from './FaqSection';
import FeatureSection from './FeatureSection';

export default function HomeSection() {
  const { setActiveSection } = useApp();
  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="hero-copy">
          <h1 id="home-title">Everyday life with <em>type 1 diabetes.</em></h1>
          <p className="hero-description">Keep your glucose readings, meals, insulin and activity together. Explore your own records and prepare for a conversation with your care team.</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="button" className="button-primary" onClick={() => setActiveSection('my-day')}>Open My Day <ArrowRight size={16} aria-hidden="true" /></button>
            <button type="button" className="button-secondary" onClick={() => setActiveSection('quick-log')}>Log a record</button>
          </div>
        </div>
        <HeroCarousel />
      </section>
      <FeatureSection onNavigate={setActiveSection} />

      <FaqSection onNavigate={setActiveSection} />
    </div>
  );
}
