// preloader.js — прелоадер с процентами (фирменный приём Active Theory)
import { gsap } from '../main.js';

export function initPreloader() {
  const pre = document.getElementById('preloader');
  const fill = document.getElementById('preloaderFill');
  const pct = document.getElementById('preloaderPct');
  if (!pre) return;

  let p = 0;
  let started = false;

  const finish = () => {
    if (started) return;
    started = true;
    pre.classList.add('done');
    heroIntro();
  };

  const tick = setInterval(() => {
    p = Math.min(100, p + 6 + Math.random() * 12);
    if (fill) fill.style.width = p + '%';
    if (pct) pct.textContent = Math.round(p) + '%';
    if (p >= 100) { clearInterval(tick); setTimeout(finish, 250); }
  }, 90);

  window.addEventListener('load', () => { p = Math.max(p, 96); });
  setTimeout(finish, 5200); // страховка, если load завис
}

function heroIntro() {
  if (!window.gsap) {
    document.querySelectorAll('.display .line>span').forEach((s) => { s.style.transform = 'none'; });
    document.querySelectorAll('.display .grad>span,[data-reveal]').forEach((s) => { s.style.opacity = 1; s.style.transform = 'none'; });
    return;
  }
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.to('.display .line>span', { y: 0, duration: 1.1, stagger: 0.09 }, 0.05)
    .to('.display .grad>span', { opacity: 1, duration: 0.7 }, 0.6)
    .to('[data-reveal]', { opacity: 1, y: 0, duration: 0.9, stagger: 0.1 }, 0.55);
}
