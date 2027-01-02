'use client';

import { useId } from 'react';
import { ArrowRight } from 'lucide-react';
import { faqCopy, faqItems } from '@/data/faq';
import { CARBOHYDRATE_DISCLAIMER } from '@/data/disclaimers';
import type { NavigationSection } from '@/types';
import styles from './FaqSection.module.css';

export default function FaqSection({ onNavigate }: { onNavigate?: (section: NavigationSection) => void }) {
  const prefix = useId();
  return <section className={styles.faq} aria-labelledby={`${prefix}-heading`}>
    <header className={styles.heading}>
      <h2 id={`${prefix}-heading`}>{faqCopy.heading}</h2>
    </header>

    <div className={styles.cards} role="group" aria-label={faqCopy.cardsLabel}>
      {faqItems.map(item => {
        return <article key={item.id} className={styles.card}>
          <h3>{item.question}</h3>
          <div className={styles.answer}><p className={styles.summary}>{item.answer}</p>
          {item.id === 'dosing' && <p className={styles.disclaimer}>{CARBOHYDRATE_DISCLAIMER}</p>}
          {item.cta && <a className={styles.cta} href={item.cta.href} onClick={event => {
            if (!onNavigate || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onNavigate(item.cta!.section);
          }}>{item.cta.label}<ArrowRight size={17} aria-hidden="true" /></a>}
          </div>
        </article>;
      })}
    </div>

  </section>;
}
