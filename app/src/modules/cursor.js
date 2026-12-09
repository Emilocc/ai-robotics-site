// cursor.js — кастомный курсор: точка + отстающее кольцо
import { gsap } from '../main.js';

export function initCursor() {
  const dot = document.getElementById('cursorDot');
  const ring = document.getElementById('cursorRing');
  if (!dot || !ring) return;
  if (!window.matchMedia('(pointer:fine)').matches) {
    dot.style.display = 'none';
    ring.style.display = 'none';
    return;
  }

  const pos = { x: -100, y: -100 };
  const ringPos = { x: -100, y: -100 };

  window.addEventListener('pointermove', (e) => {
    pos.x = e.clientX; pos.y = e.clientY;
    dot.style.transform = `translate(${pos.x}px,${pos.y}px) translate(-50%,-50%)`;
  }, { passive: true });

  gsap.ticker.add(() => {
    ringPos.x += (pos.x - ringPos.x) * 0.16;
    ringPos.y += (pos.y - ringPos.y) * 0.16;
    ring.style.transform = `translate(${ringPos.x}px,${ringPos.y}px) translate(-50%,-50%)`;
  });

  document.querySelectorAll('a,button,input[type=range],summary,[data-cursor]').forEach((el) => {
    el.addEventListener('pointerenter', () => {
      ring.classList.add('hover');
      if (el.getAttribute && el.getAttribute('data-cursor') === 'drag') ring.classList.add('drag');
    });
    el.addEventListener('pointerleave', () => ring.classList.remove('hover', 'drag'));
  });
}
