'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { canRotateCarousel, carouselIndex } from '@/utils/carousel';
import styles from './HeroCarousel.module.css';

const DURATION = 6500;
const slides = [
  { id: 'insulin', alt: 'A person administering insulin into their abdomen as part of their daily routine', title: 'Insulin in everyday life', position: '50% 58%', height: 1620 },
  { id: 'checking', alt: 'A woman holding a glucometer and checking her blood glucose at home', title: 'Checking glucose at home', position: '66% 50%', height: 720 },
  { id: 'meter', alt: 'Hands holding a glucometer in a sunlit room, with diabetes supplies on a nearby table', title: 'Glucose monitoring supplies', position: '50% 54%', height: 1620 },
] as const;

export default function HeroCarousel() {
  const [active, setActive] = useState(0);
  const [requested, setRequested] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(true);
  const [inView, setInView] = useState(false);
  const root = useRef<HTMLElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const rotationBeforePointerFocus = useRef(false);
  const slide = slides[active];

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => { if (motion.matches) setRequested(false); };
    const updateVisibility = () => setVisible(!document.hidden);
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    motion.addEventListener('change', updateMotion);
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    if (root.current) observer.observe(root.current);
    return () => {
      document.removeEventListener('visibilitychange', updateVisibility);
      motion.removeEventListener('change', updateMotion);
      observer.disconnect();
    };
  }, []);

  // The server-rendered first image may finish loading before hydration.
  useEffect(() => {
    const current = image.current;
    if (current?.complete) {
      setReady(current.naturalWidth > 0);
      setFailed(current.naturalWidth === 0);
      if (!current.naturalWidth) setRequested(false);
    }
  }, [active]);

  useEffect(() => {
    if (!canRotateCarousel({ requested, hovered, visible, inView, ready })) return;
    const timer = window.setTimeout(() => {
      setReady(false);
      setFailed(false);
      setActive(value => carouselIndex(value + 1, slides.length));
    }, DURATION);
    return () => window.clearTimeout(timer);
  }, [requested, hovered, visible, inView, ready, active]);

  const move = (step: number) => {
    setRequested(false);
    setReady(false);
    setFailed(false);
    setActive(value => carouselIndex(value + step, slides.length));
  };
  const beginSwipe = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const endSwipe = (event: PointerEvent<HTMLDivElement>) => {
    const origin = start.current;
    start.current = null;
    if (!origin || origin.id !== event.pointerId) return;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
  };

  return <section ref={root} className={styles.carousel} aria-label="Everyday life with type 1" aria-roledescription="carousel"
    onFocusCapture={() => setRequested(false)}
    onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
    onPointerLeave={() => setHovered(false)}
    onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }
    }}>
    <div className={styles.scene} role="group" aria-roledescription="slide" aria-label={`${active + 1} of ${slides.length}`}
      onPointerDown={beginSwipe} onPointerUp={endSwipe} onPointerCancel={() => { start.current = null; }}>
      {/* The static Worker has no image optimizer. Ship only the selected, responsive WebP. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={image} key={slide.id} src={`/images/hero/${slide.id}-1080.webp`}
        srcSet={`/images/hero/${slide.id}-720.webp 720w, /images/hero/${slide.id}-1080.webp 1080w`}
        sizes="(max-width: 767px) 88vw, (max-width: 1150px) 45vw, 540px"
        width={1080} height={slide.height} alt={slide.alt}
        fetchPriority={active === 0 ? 'high' : 'auto'} className={styles.photo}
        style={{ objectPosition: slide.position }} draggable={false}
        onLoad={() => { setReady(true); setFailed(false); }}
        onError={() => { setReady(false); setFailed(true); setRequested(false); }}
      />
      {failed && <span className={styles.unavailable}>Photo unavailable</span>}
      <div className={styles.shade} aria-hidden="true" />
      <div className={styles.caption}><p>{slide.title}</p></div>
    </div>
    <div className={styles.controls}>
      <span className={styles.count} aria-hidden="true">{active + 1} / {slides.length}</span>
      <button type="button" className={styles.control} aria-label="Previous photo" onClick={() => move(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
      <button type="button" className={styles.control} aria-label="Next photo" onClick={() => move(1)}><ChevronRight size={20} aria-hidden="true" /></button>
      <button type="button" className={styles.control} aria-label={requested ? 'Pause slideshow' : 'Play slideshow'}
        onPointerDown={() => { rotationBeforePointerFocus.current = requested; }}
        onClick={event => setRequested(event.detail > 0 ? !rotationBeforePointerFocus.current : !requested)}>
        {requested ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
      </button>
    </div>
    <span className="sr-only" role="status" aria-live={requested ? 'off' : 'polite'}>{`Photo ${active + 1} of ${slides.length}: ${slide.title}`}</span>
  </section>;
}
