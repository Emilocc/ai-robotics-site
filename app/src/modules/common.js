// common.js — ленивые видео, прогресс-рейл, reveal-анимации секций
import { gsap, ScrollTrigger, REDUCED } from '../main.js';

/* ---------- Ленивые видео: играем только когда в кадре ---------- */
export function initLazyVideos() {
  const videos = document.querySelectorAll('video[data-lazy-video]');
  if (!videos.length) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const v = entry.target;
      if (entry.isIntersecting) v.play().catch(() => {});
      else v.pause();
    });
  }, { rootMargin: '250px' });
  videos.forEach((v) => {
    io.observe(v);
    // снижаем нагрузку на мобильных: ограничить частоту кадров нельзя, но можно lower CPU через paused вне экрана (уже сделано)
  });
}

/* ---------- Прогресс-рейл слева + метка секции ---------- */
export function initRail() {
  const railFill = document.getElementById('railFill');
  const railLabel = document.getElementById('railLabel');
  const sections = Array.from(document.querySelectorAll('.panel[data-section]'));

  const onScroll = () => {
    const doc = document.documentElement;
    const total = doc.scrollHeight - window.innerHeight;
    const pr = total > 0 ? window.scrollY / total : 0;
    if (railFill) railFill.style.height = (pr * 100).toFixed(1) + '%';
    let label = '';
    for (const s of sections) {
      if (s.getBoundingClientRect().top <= window.innerHeight * 0.5) label = s.getAttribute('data-section') || '';
    }
    if (railLabel && label) railLabel.textContent = label;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/* ---------- Reveal-анимации для [data-reveal] вне hero ---------- */
export function initReveals() {
  if (REDUCED || !gsap) {
    document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('reveal-done'));
    return;
  }
  // hero уже анимируется в preloader.heroIntro — исключаем
  document.querySelectorAll('.panel:not(.hero)').forEach((panel) => {
    const items = panel.querySelectorAll('[data-reveal]');
    if (!items.length) return;
    gsap.fromTo(items,
      { opacity: 0, y: 34 },
      {
        opacity: 1, y: 0, duration: 0.85, stagger: 0.08, ease: 'power3.out',
        scrollTrigger: { trigger: panel, start: 'top 62%' }
      });
  });
}
