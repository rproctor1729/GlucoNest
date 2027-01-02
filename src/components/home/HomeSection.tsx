'use client';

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
          <h1 id="home-title">Everyday life with <span className="whitespace-nowrap">type 1</span> diabetes.</h1>
          <p className="hero-description">Keep your glucose readings, meals, insulin and activity together. Explore your own records and prepare for a conversation with your care team.</p>
          <div className="hero-actions">
            <button type="button" className="button-primary" onClick={() => setActiveSection('my-day')}>Open My Day</button>
            <button type="button" className="hero-secondary" onClick={() => setActiveSection('quick-log')}>Log a record</button>
          </div>
        </div>
        <HeroCarousel />
      </section>
      <FeatureSection onNavigate={setActiveSection} />

      <FaqSection onNavigate={setActiveSection} />
    </div>
  );
}
