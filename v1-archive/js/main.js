/* ============================================================
   main.js — boot: preloader, smooth scroll (Lenis+GSAP),
   custom cursor, progress rail, section reveals
   ============================================================ */
(function () {
  'use strict';

  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (REDUCED) document.documentElement.classList.add('no-motion');

  var hasGSAP = typeof window.gsap !== 'undefined';
  var hasST = hasGSAP && typeof window.ScrollTrigger !== 'undefined';
  var hasLenis = typeof window.Lenis === 'function';
  if (hasST) window.gsap.registerPlugin(window.ScrollTrigger);

  /* ---------------- Lenis smooth scroll ---------------- */
  var lenis = null;
  if (hasLenis && hasST && !REDUCED) {
    lenis = new window.Lenis({ duration: 1.15, smoothWheel: true });
    lenis.on('scroll', window.ScrollTrigger.update);
    window.gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    window.gsap.ticker.lagSmoothing(0);
  }

  function scrollToTarget(sel) {
    var el = document.querySelector(sel);
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: 0, duration: 1.4 });
    else el.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
  }
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var href = a.getAttribute('href');
      if (href && href.length > 1) { e.preventDefault(); scrollToTarget(href); }
    });
  });

  /* ---------------- Custom cursor ---------------- */
  var dot = document.getElementById('cursorDot');
  var ring = document.getElementById('cursorRing');
  if (dot && ring && window.matchMedia('(pointer:fine)').matches) {
    var rx = -100, ry = -100, tx = -100, ty = -100;
    window.addEventListener('pointermove', function (e) {
      tx = e.clientX; ty = e.clientY;
      dot.style.transform = 'translate(' + tx + 'px,' + ty + 'px) translate(-50%,-50%)';
    }, { passive: true });
    (function ringLoop() {
      rx += (tx - rx) * 0.16; ry += (ty - ry) * 0.16;
      ring.style.transform = 'translate(' + rx + 'px,' + ry + 'px) translate(-50%,-50%)';
      requestAnimationFrame(ringLoop);
    })();
    // hover states
    document.querySelectorAll('a,button,[data-cursor],input[type=range],summary').forEach(function (el) {
      el.addEventListener('pointerenter', function () {
        ring.classList.add('hover');
        if (el.getAttribute('data-cursor') === 'drag') ring.classList.add('drag');
      });
      el.addEventListener('pointerleave', function () { ring.classList.remove('hover', 'drag'); });
    });
  } else if (dot && ring) { dot.style.display = 'none'; ring.style.display = 'none'; }

  /* ---------------- Preloader ---------------- */
  var pre = document.getElementById('preloader');
  var fill = document.getElementById('preloaderFill');
  var pct = document.getElementById('preloaderPct');
  var p = 0;
  var started = false;
  function finishLoad() {
    if (started) return;
    started = true;
    document.body.removeAttribute('data-loading');
    if (pre) pre.classList.add('done');
    heroIntro();
  }
  var tick = setInterval(function () {
    p = Math.min(100, p + 6 + Math.random() * 12);
    if (fill) fill.style.width = p + '%';
    if (pct) pct.textContent = Math.round(p) + '%';
    if (p >= 100) { clearInterval(tick); setTimeout(finishLoad, 250); }
  }, 90);
  window.addEventListener('load', function () { p = Math.max(p, 96); });

  /* ---------------- Hero intro ---------------- */
  function heroIntro() {
    if (!hasGSAP) {
      document.querySelectorAll('.display .line>span').forEach(function (s) { s.style.transform = 'none'; });
      document.querySelectorAll('.display .grad>span,.reveal').forEach(function (s) { s.style.opacity = 1; s.style.transform = 'none'; });
      return;
    }
    var gsap = window.gsap;
    var tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.to('.display .line>span', { y: 0, duration: 1.1, stagger: 0.09 }, 0.05)
      .to('.display .grad>span', { opacity: 1, duration: 0.7 }, 0.6)
      .to('.reveal', { opacity: 1, y: 0, duration: 0.9, stagger: 0.12 }, 0.55);
  }

  /* ---------------- Scroll reveals for sections ---------------- */
  if (hasST && !REDUCED) {
    var gsap = window.gsap;
    document.querySelectorAll('.panel').forEach(function (panel) {
      var items = panel.querySelectorAll('.panel-head .num,.panel-head h2,.panel-head .panel-lead,.lab,.formula,.fcard,.acc details,.src-list li');
      if (!items.length) return;
      gsap.fromTo(items,
        { opacity: 0, y: 34 },
        {
          opacity: 1, y: 0, duration: 0.85, stagger: 0.08, ease: 'power3.out',
          scrollTrigger: { trigger: panel, start: 'top 62%' }
        });
    });
  } else {
    document.querySelectorAll('.reveal').forEach(function (el) { el.style.opacity = 1; el.style.transform = 'none'; });
  }

  /* ---------------- Progress rail + section label ---------------- */
  var railFill = document.getElementById('railFill');
  var railLabel = document.getElementById('railLabel');
  var sections = Array.prototype.slice.call(document.querySelectorAll('.panel[data-section],footer#footer'));

  function onScroll() {
    var doc = document.documentElement;
    var total = doc.scrollHeight - window.innerHeight;
    var pr = total > 0 ? window.scrollY / total : 0;
    if (railFill) railFill.style.height = (pr * 100).toFixed(1) + '%';
    var label = '';
    for (var i = 0; i < sections.length; i++) {
      var r = sections[i].getBoundingClientRect();
      if (r.top <= window.innerHeight * 0.5) label = sections[i].getAttribute('data-section') || '';
    }
    if (railLabel && label) railLabel.textContent = label;
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------------- Fallback: hide preloader if libs failed ---------------- */
  setTimeout(finishLoad, 5200);
})();
