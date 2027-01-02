'use client';

import Image from 'next/image';
import { type MouseEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { features } from '@/data/features';
import { featureCopy } from '@/data/featureCopy';
import { CARBOHYDRATE_DISCLAIMER } from '@/data/disclaimers';
import { sectionFromHash } from '@/lib/navigation';
import type { NavigationSection } from '@/types';
import styles from './FeatureSection.module.css';

export default function FeatureSection({ onNavigate }: { onNavigate: (section: NavigationSection) => void }) {
  const navigate = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || href.includes('/')) return;
    const section = sectionFromHash(href);
    if (section) { event.preventDefault(); onNavigate(section); }
  };
  return <section id="discover" className={styles.features} aria-label={featureCopy.sectionLabel}>
    {features.map(({ id, title, description, href, cta, PreviewComponent }) => {
      const food = id === 'food';
      return <a key={id} href={href} className={`${styles.card} ${food ? styles.foodCard : ''}`} onClick={event => navigate(event, href)}>
        {food && <div className={styles.foodImage}>
          <Image src="/images/indian-meal.webp" width={1254} height={1254} sizes="(max-width: 767px) 92vw, (max-width: 1440px) 46vw, 662px" loading="lazy" alt={featureCopy.foodAlt} />
          <p className={styles.caption}>{featureCopy.foodCaption}</p>
        </div>}
        <div className={styles.cardContent}>
          <h2 className={styles.title}>{title}</h2>
          <p className={styles.description}>{description}</p>
          {food && <><PreviewComponent /><p className={styles.disclaimer}>{CARBOHYDRATE_DISCLAIMER}</p></>}
          <span className={styles.cta}>{cta}<ArrowRight size={17} aria-hidden="true" /></span>
        </div>
        {!food && <PreviewComponent />}
      </a>;
    })}
  </section>;
}
