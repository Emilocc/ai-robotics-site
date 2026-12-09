// smooth.js — Lenis smooth scroll, синхронизированный с GSAP ScrollTrigger
import Lenis from 'lenis';
import { gsap, ScrollTrigger, REDUCED } from '../main.js';

export function initSmooth() {
  if (REDUCED) return null;

  const lenis = new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true
  });

  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  // якорные ссылки — плавный скролл через Lenis
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const href = a.getAttribute('href');
      if (href && href.length > 1) {
        e.preventDefault();
        const el = document.querySelector(href);
        if (el) lenis.scrollTo(el, { duration: 1.5 });
      }
    });
  });

  return lenis;
}
