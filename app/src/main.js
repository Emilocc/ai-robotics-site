// main.js — точка входа: порядок инициализации + общие утилиты
import 'katex/dist/katex.min.css';
import './styles/style.css';

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { initSmooth } from './modules/smooth.js';
import { initCursor } from './modules/cursor.js';
import { initPreloader } from './modules/preloader.js';
import { renderAllFormulas } from './modules/katex-render.js';
import { initHero } from './modules/hero.js';
import { initIndustrial } from './modules/industrial.js';
import { initService } from './modules/service.js';
import { initMedical } from './modules/medical.js';
import { initHRI } from './modules/hri.js';
import { initFooter } from './modules/footer.js';
import { initLazyVideos, initRail, initReveals } from './modules/common.js';

gsap.registerPlugin(ScrollTrigger);

export const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (REDUCED) document.documentElement.classList.add('no-motion');

export const DPR = Math.min(window.devicePixelRatio || 1, 2);

/* порядок важен: сначала инфраструктура, потом тяжёлые сцены */
initPreloader();
const lenis = initSmooth();
initCursor();
renderAllFormulas();
initLazyVideos();
initRail();
initHero();
initIndustrial();
initService();
initMedical();
initHRI();
initFooter();
initReveals();

/* ScrollTrigger должен пересчитаться после раскладки всех секций */
requestAnimationFrame(() => ScrollTrigger.refresh());
window.addEventListener('load', () => ScrollTrigger.refresh());

export { gsap, ScrollTrigger, lenis };
