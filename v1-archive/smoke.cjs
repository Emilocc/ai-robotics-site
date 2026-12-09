// smoke.cjs — runtime smoke test for hero.js / labs.js / main.js under Node.
// Stubs a minimal DOM + canvas; uses the REAL Three.js for API surface.
// Any ReferenceError/TypeError in widget code paths will surface here.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Hard watchdog: if we are stuck in a sync loop it will never fire; if the
// event loop is alive but the process refuses to end, it exits with code 3.
const WATCHDOG = setTimeout(() => { fs.writeSync(2, 'WATCHDOG: event loop alive but process did not end\n'); process.exit(3); }, 15000);

function phase(msg) { fs.writeSync(2, '[smoke] ' + msg + '\n'); }
process.on('exit', () => { try { fs.writeSync(2, '[smoke] process exit\n'); } catch {} });

const BASE = __dirname;

/* ---------------- THREE (real, WebGLRenderer stubbed) ---------------- */
const REAL_THREE = require(path.join(BASE, 'vendor', 'three.min.js'));
class FakeRenderer {
  constructor() {}
  setPixelRatio() {}
  setSize() {}
  render() {}
  dispose() {}
}
const THREE = new Proxy(REAL_THREE, {
  get(t, p) { if (p === 'WebGLRenderer') return FakeRenderer; return t[p]; }
});

/* ---------------- canvas 2D no-op context ---------------- */
function makeCtx(w, h) {
  const store = {};
  const target = {
    canvas: null,
    getImageData: (x, y, iw, ih) => ({ data: new Uint8ClampedArray(Math.max(4, iw * ih * 4)) }),
    measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  return new Proxy(target, {
    get(t, p) {
      if (p in t) return t[p];
      if (p in store) return store[p];
      return function () {};
    },
    set(t, p, v) { store[p] = v; return true; }
  });
}

function makeStyle() {
  return {
    setProperty() {}, removeProperty() {}, cssText: '',
  };
}

function makeCanvasEl() {
  const el = {
    tagName: 'CANVAS',
    style: makeStyle(),
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    width: 300, height: 150,
    listeners: {},
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 480 }),
    setAttribute() {}, getAttribute: () => null,
  };
  const ctx = makeCtx();
  el.getContext = () => ctx;
  return el;
}

function makeEl(id) {
  const el = {
    id, tagName: 'DIV',
    style: makeStyle(),
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    listeners: {},
    textContent: '',
    value: '1', max: '100', min: '0',
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 480 }),
    setAttribute() {}, getAttribute: () => null,
    querySelectorAll: () => [],
    appendChild() {}, focus() {},
  };
  return el;
}

const elements = {};
function el(id) { return (elements[id] = elements[id] || makeEl(id)); }
// canvases that labs/hero reference
['heroCanvas', 'nnCanvas', 'lidarCanvas', 'tremorCanvas', 'hriCanvas', 'boidsCanvas'].forEach(id => { elements[id] = makeCanvasEl(); });

const ids = ['preloader', 'preloaderFill', 'preloaderPct', 'cursorDot', 'cursorRing', 'railLabel', 'railFill',
  'navToggle', 'navLinks', 'trainSlider', 'trainOut', 'nnRead', 'lossVal', 'lossFill', 'lidarRead', 'lidarReset',
  'lidarScan', 'tremorSlider', 'tremorOut', 'tremorRead', 'jacobianGrid', 'stiffSlider', 'stiffOut', 'dampSlider',
  'dampOut', 'hriRead', 'boidsRead', 'startBtn', 'hero', 'acc', 'footer', 'qa', 'sources', 'smooth-content'];
ids.forEach(id => el(id));

/* ---------------- DOM stub ---------------- */
const htmlEl = {
  classList: { add() {} }, scrollHeight: 8000, style: makeStyle(),
  addEventListener() {}, removeEventListener() {},
};
const documentStub = {
  documentElement: htmlEl,
  hidden: false,
  body: {
    removeAttribute() {}, setAttribute() {}, hasAttribute: () => false,
    appendChild() {}, removeChild() {},
    addEventListener() {}, removeEventListener() {},
    style: makeStyle(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }),
  },
  getElementById: (id) => (id in elements ? elements[id] : (elements[id] = makeEl(id))),
  createElement: (tag) => (String(tag).toLowerCase() === 'canvas' ? makeCanvasEl() : makeEl('dyn')),
  querySelector: (sel) => (sel === '#hero' || sel === 'hero' ? elements['hero'] : el('q-' + sel.replace(/\W/g, ''))),
  querySelectorAll: () => [],
  addEventListener() {},
};

/* ---------------- rAF pump ---------------- */
let rafQ = [];
let rafCount = 0;
const RAF_CAP = 240;
let nowMs = 1000;
function raf(fn) {
  if (rafCount >= RAF_CAP) return 0;
  rafCount++;
  rafQ.push(fn);
  return rafCount;
}
function pump(frames) {
  const t0 = Date.now();
  for (let i = 0; i < frames && rafQ.length; i++) {
    if (Date.now() - t0 > 2500) {
      errors.push('pump: wall-clock budget exceeded after ' + i + ' frames, pending=' + rafQ.length);
      rafQ = [];
      return;
    }
    const q = rafQ; rafQ = [];
    nowMs += 16.7;
    q.forEach(fn => { try { fn(nowMs); } catch (e) { reportError('rAF frame', e); } });
  }
}

/* ---------------- window stub ---------------- */
const errors = [];
function reportError(where, e) {
  let loc = '';
  if (e && e.stack) {
    const frames = e.stack.split('\n').filter(l => /\(|@/.test(l)).slice(0, 2);
    loc = frames.map(f => (f.match(/([A-Za-z0-9_.\-\/]+\.js:\d+:\d+)/) || [])[1] || '').join(' ');
  }
  errors.push(where + ': ' + (e && e.message) + (loc ? ' @ ' + loc : ''));
}
const windowStub = {
  innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1, scrollY: 0, pageYOffset: 0,
  history: { scrollRestoration: 'auto' },
  matchMedia: () => ({ matches: false }),
  addEventListener(ev, fn) {
    if (ev === 'load') setTimeout(() => { try { fn(); } catch (e) { reportError('window.load', e); } }, 30);
  },
  removeEventListener() {},
  requestAnimationFrame: raf,
  setTimeout, clearTimeout, setInterval, clearInterval,
  scrollTo() {},
  performance,
};
windowStub.window = windowStub;
windowStub.document = documentStub;  // gsap's _windowExists checks window.document

const sandbox = {
  window: windowStub,
  document: documentStub,
  THREE,
  Math, console,
  performance, setTimeout, clearTimeout, setInterval, clearInterval,
  requestAnimationFrame: raf,
  getComputedStyle: () => new Proxy({ getPropertyValue: () => '' }, { get: (t, p) => (p in t ? t[p] : '') }),
  navigator: { userAgent: 'node' },
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

/* ---------------- load scripts in order ---------------- */
const scripts = ['vendor/three.min.js', 'vendor/gsap.min.js', 'vendor/ScrollTrigger.min.js', 'vendor/lenis.min.js', 'js/hero.js', 'js/labs.js', 'js/main.js'];
// ScrollTrigger's DOM wiring cannot complete against the stub; from the very
// start we substitute a harmless dummy so the smoke exercises OUR code only.
sandbox.window.ScrollTrigger = { register() {}, create() { return {}; }, update() {}, refresh() {}, getAll() { return []; } };
for (const s of scripts) {
  if (s === 'vendor/ScrollTrigger.min.js') { console.log('SKIP    ' + s + ' (dummy substituted)'); continue; }
  const code = fs.readFileSync(path.join(BASE, s), 'utf8');
  const t0 = Date.now();
  phase('loading ' + s);
  try {
    vm.runInContext(code, sandbox, { filename: s });
    console.log('LOADED  ' + s + ' (' + (Date.now() - t0) + 'ms)');
  } catch (e) {
    reportError('script ' + s, e);
    console.log('ERRLOAD ' + s);
  }
  pump(30); // let scheduled frames run between loads
  phase('pumped after ' + s);
}

// pump the rest
pump(RAF_CAP);

// fire slider input handlers once (tests update paths)
for (const id of ['trainSlider', 'tremorSlider', 'stiffSlider', 'dampSlider']) {
  const elm = elements[id];
  if (elm && elm.listeners.input) {
    elm.value = '77';
    elm.listeners.input.forEach(fn => { try { fn({ target: elm }); } catch (e) { reportError('input ' + id, e); } });
  }
}
pump(40);

if (errors.length) {
  console.log('SMOKE FAILED (' + errors.length + ' errors):');
  errors.slice(0, 12).forEach(e => console.log('  - ' + e));
  process.exit(1);
} else {
  console.log('SMOKE OK — ' + rafCount + ' frames executed across hero/labs/main without runtime errors');
}
