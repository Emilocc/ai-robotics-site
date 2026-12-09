// medical.js — курсор = джойстик хирурга: сырой тремор vs сглаживание ИИ + матрица Якоби
export function initMedical() {
  const canvas = document.getElementById('tremorCanvas');
  const section = document.getElementById('medical');
  const slider = document.getElementById('tremorSlider');
  const out = document.getElementById('tremorOut');
  const read = document.getElementById('tremorRead');
  const jcells = {};
  document.querySelectorAll('#jacobianGrid b[data-j]').forEach((b) => { jcells[b.getAttribute('data-j')] = b; });
  if (!canvas || !section) return;

  const ctx = canvas.getContext('2d');
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const st = { w: 0, h: 0, active: false, t: 0, frame: 0 };
  const m = { x: 0, y: 0, has: false, smx: 0, smy: 0 };
  const trailRaw = [], trailSm = [];
  const lastJ = {};

  function resize() {
    const r = canvas.getBoundingClientRect();
    st.w = Math.max(50, r.width); st.h = Math.max(50, r.height);
    canvas.width = Math.round(st.w * DPR);
    canvas.height = Math.round(st.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);
  new IntersectionObserver((e) => { st.active = e[0].isIntersecting; }, { threshold: 0.05 }).observe(section);

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    m.x = e.clientX - r.left; m.y = e.clientY - r.top; m.has = true;
  });
  canvas.addEventListener('pointerleave', () => { m.has = false; });

  const updSlider = () => {
    if (!slider) return;
    const min = +slider.min || 0, max = +slider.max || 100;
    slider.style.setProperty('--fill', (((+slider.value - min) / (max - min)) * 100) + '%');
    if (out) out.textContent = slider.value + '%';
  };
  if (slider) { slider.addEventListener('input', updSlider); updSlider(); }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function frame(dt) {
    st.t += dt; st.frame++;
    const W = st.w, H = st.h;
    ctx.clearRect(0, 0, W, H);

    let target;
    if (!m.has) {
      target = {
        x: W * 0.5 + Math.sin(st.t * 0.9) * W * 0.3,
        y: H * 0.5 + Math.sin(st.t * 0.62 + 1.4) * H * 0.26
      };
    } else {
      target = { x: m.x, y: m.y };
    }

    const strength = slider ? (+slider.value / 100) : 0.55;
    const A = 8 + strength * 26;
    const raw = {
      x: target.x + (Math.sin(st.t * 13.7) * 0.55 + Math.sin(st.t * 27.1 + 1.7) * 0.3 + Math.sin(st.t * 41.3) * 0.15) * A,
      y: target.y + (Math.cos(st.t * 15.3) * 0.5 + Math.cos(st.t * 29.7 + 0.6) * 0.32 + Math.cos(st.t * 43.1) * 0.18) * A
    };
    const k = reduced ? 1 : Math.min(1, dt * 14);
    m.smx += (raw.x - m.smx) * k;
    m.smy += (raw.y - m.smy) * k;
    if (reduced) { m.smx = raw.x; m.smy = raw.y; }

    trailRaw.push(raw); trailSm.push({ x: m.smx, y: m.smy });
    if (trailRaw.length > 70) trailRaw.shift();
    if (trailSm.length > 70) trailSm.shift();

    const path = (tr, color, w) => {
      if (tr.length < 2) return;
      ctx.beginPath(); ctx.moveTo(tr[0].x, tr[0].y);
      for (let i = 1; i < tr.length; i++) ctx.lineTo(tr[i].x, tr[i].y);
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
    };
    path(trailRaw, 'rgba(255,77,0,.75)', 1.4);
    path(trailSm, '#00d9ff', 2.4);

    // энд-эффектор
    ctx.strokeStyle = '#00d9ff'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(m.smx - 9, m.smy); ctx.lineTo(m.smx - 3, m.smy);
    ctx.moveTo(m.smx + 3, m.smy); ctx.lineTo(m.smx + 9, m.smy);
    ctx.moveTo(m.smx, m.smy - 9); ctx.lineTo(m.smx, m.smy - 3);
    ctx.moveTo(m.smx, m.smy + 3); ctx.lineTo(m.smx, m.smy + 9);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(target.x, target.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(238,241,255,.5)'; ctx.fill();

    // матрица Якоби + readout
    if (st.frame % 6 === 0) {
      const qx = m.smx - W / 2, qy = m.smy - H / 2;
      const J = {
        '11': 1 - 0.3 * Math.sin(qx * 0.012),
        '12': 0.2 * Math.cos(qy * 0.014),
        '13': 0.05 * Math.sin(qx * 0.02 + qy * 0.01),
        '21': 0.25 * Math.sin(qy * 0.016),
        '22': 1 - 0.3 * Math.cos(qx * 0.011),
        '23': 0.08 * Math.cos((qx + qy) * 0.013),
        '31': 0.04 * Math.cos(qx * 0.017),
        '32': 0.06 * Math.sin(qy * 0.019),
        '33': 1 - 0.2 * Math.sin((qx + qy) * 0.009)
      };
      for (const key of Object.keys(J)) {
        const b = jcells[key]; if (!b) continue;
        const val = J[key];
        const txt = (val >= 0 ? '+' : '') + val.toFixed(2);
        const changed = lastJ[key] !== undefined && Math.abs(val - lastJ[key]) > 0.02;
        if (b.textContent !== txt) b.textContent = txt;
        b.classList.toggle('hot', changed);
        lastJ[key] = val;
      }
      const dev = Math.hypot(raw.x - m.smx, raw.y - m.smy);
      if (read) read.textContent = 'СГЛАЖЕНО · ОТКЛОНЕНИЕ ' + dev.toFixed(0) + ' PX';
    }
  }

  if (reduced) {
    frame(0.016);
  } else {
    let last = performance.now();
    const loop = (now) => {
      requestAnimationFrame(loop);
      if (!st.active || document.hidden) { last = now; return; }
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      frame(dt);
    };
    requestAnimationFrame(loop);
  }
}
