'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import ReactBitsCarousel from './ReactBitsCarousel';
import { useApp } from '@/context/AppContext';
import styles from './HeroCarousel.module.css';

const DURATION = 6500;
const slides = [
  { id: 'insulin', image: '/images/hero/insulin.jpg', alt: 'A person administering insulin into their abdomen as part of their daily routine', title: 'Insulin in everyday life', position: '50% 58%', label: 'Insulin and everyday life' },
  { id: 'checking', image: '/images/hero/checking.jpg', alt: 'A woman holding a glucometer and checking her blood glucose at home', title: 'Checking glucose at home', position: '66% 50%', label: 'Checking glucose at home' },
  { id: 'meter', image: '/images/hero/meter.jpg', alt: 'Hands holding a glucometer in a sunlit room, with diabetes supplies on a nearby table', title: 'Glucose monitoring supplies', position: '50% 54%', label: 'Glucose monitoring supplies' },
] as const;

export default function HeroCarousel() {
  const { darkMode } = useApp();
  const [active, setActive] = useState(0);
  const [requested, setRequested] = useState(false);
  const [loaded, setLoaded] = useState<boolean[]>([false, false, false]);
  const rotationBeforePointerFocus = useRef(false);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => { if (motion.matches) setRequested(false); };
    motion.addEventListener('change', updateMotion);
    return () => motion.removeEventListener('change', updateMotion);
  }, []);

  const items = slides.map((slide, index) => <div key={slide.id} className={styles.scene}>
    <Image src={slide.image} alt={slide.alt} fill priority={index === 0} loading={index === 0 ? undefined : 'eager'} sizes="(max-width: 767px) 88vw, (max-width: 1150px) 45vw, 520px" className={styles.photo} style={{ objectPosition: slide.position }} draggable={false}
      onLoad={() => setLoaded(previous => previous[index] ? previous : previous.map((value, i) => i === index ? true : value))} />
    <div className={styles.shade} />
    <div className={styles.caption}><p>{slide.title}</p></div>
  </div>);

  return <div className={styles.carousel} onFocusCapture={() => setRequested(false)}>
    <ReactBitsCarousel items={items} baseWidth="100%" aspectRatio={1.08} viewportAspectRatio="var(--hero-carousel-ratio)"
      effect="slide" indicator="bars" radius={12} frame arrows loop draggable
      autoplay={requested && loaded.every(Boolean)} autoplayDelay={DURATION} pauseOnHover
      theme={darkMode ? 'dark' : 'light'} ariaLabel="Everyday life with type 1"
      onChange={setActive} onInteraction={() => setRequested(false)}
      rotationControl={<button type="button" data-rotation-control className="rb-carousel-arrow"
        aria-label={requested ? 'Pause slideshow' : 'Play slideshow'}
        onPointerDown={() => { rotationBeforePointerFocus.current = requested; }}
        onClick={event => setRequested(event.detail > 0 ? !rotationBeforePointerFocus.current : !requested)}>
        {requested ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
      </button>} />
    <span className="sr-only" role="status" aria-live={requested ? 'off' : 'polite'}>{`Photo ${active + 1} of ${slides.length}: ${slides[active].label}`}</span>
  </div>;
}
