// footer.js — рой из 100 дронов (алгоритм Боида), по наведению собирается в слово «БУДУЩЕЕ»
export function initFooter() {
  const canvas = document.getElementById('boidsCanvas');
  const section = document.getElementById('future');
  const read = document.getElementById('boidsRead');
  if (!canvas || !section) return;

  const ctx = canvas.getContext('2d');
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const N = 100;
  const st = { w: 0, h: 0, active: false, t: 0, frame: 0, inited: false, ptsW: 0, ptsH: 0 };
  const boids = [];
  const wordPts = [];
  let mode = 'flock';

  function resize() {
    const r = canvas.getBoundingClientRect();
    st.w = Math.max(50, r.width); st.h = Math.max(50, r.height);
    canvas.width = Math.round(st.w * DPR);
    canvas.height = Math.round(st.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    st.ptsW = 0; // пересемплировать слово под новый размер
  }
  resize();
  window.addEventListener('resize', resize);
  new IntersectionObserver((e) => { st.active = e[0].isIntersecting; }, { threshold: 0.05 }).observe(section);

  canvas.addEventListener('pointerenter', () => { mode = 'word'; });
  canvas.addEventListener('pointerleave', () => { mode = 'flock'; });
  canvas.addEventListener('pointerdown', () => { mode = mode === 'word' ? 'flock' : 'word'; });

  function sampleWord() {
    const off = document.createElement('canvas');
    off.width = st.w; off.height = st.h;
    const octx = off.getContext('2d');
    const fs = Math.min(st.w * 0.2, st.h * 0.5);
    octx.font = '800 ' + fs + 'px Unbounded, Arial, sans-serif';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.fillStyle = '#fff';
    octx.fillText('БУДУЩЕЕ', st.w / 2, st.h / 2);
    const img = octx.getImageData(0, 0, st.w, st.h).data;
    wordPts.length = 0;
    for (let y = 0; y < st.h; y += 5) {
      for (let x = 0; x < st.w; x += 5) {
        if (img[(y * st.w + x) * 4 + 3] > 128) wordPts.push({ x, y });
      }
    }
    // перемешать — чтобы 100 дронов равномерно легли по буквам
    for (let i = wordPts.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const tmp = wordPts[i]; wordPts[i] = wordPts[j]; wordPts[j] = tmp;
    }
    st.ptsW = st.w; st.ptsH = st.h;
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function frame(dt) {
    st.t += dt; st.frame++;
    const W = st.w, H = st.h;
    ctx.clearRect(0, 0, W, H);

    if (!st.inited) {
      st.inited = true;
      for (let i = 0; i < N; i++) {
        boids.push({
          x: Math.random() * W, y: Math.random() * H,
          vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60,
          tg: i
        });
      }
    }
    if (!st.ptsW) sampleWord();

    for (let i = 0; i < N; i++) {
      const b = boids[i];
      if (mode === 'word' && wordPts.length) {
        const tp = wordPts[b.tg % wordPts.length];
        b.vx += (tp.x - b.x) * 2.4 * dt;
        b.vy += (tp.y - b.y) * 2.4 * dt;
        // мягкое разделение
        for (let j = 0; j < N; j += 6) {
          if (j === i) continue;
          const o = boids[j];
          const sx = b.x - o.x, sy = b.y - o.y;
          const sd = sx * sx + sy * sy;
          if (sd < 130 && sd > 0.01) {
            const f = 30 / sd;
            b.vx += sx * f * dt * 8;
            b.vy += sy * f * dt * 8;
          }
        }
        b.vx *= 0.9; b.vy *= 0.9;
      } else {
        // классический Боид
        let cx = 0, cy = 0, alx = 0, aly = 0, sepx = 0, sepy = 0, cnt = 0;
        for (let j = 0; j < N; j++) {
          if (j === i) continue;
          const o = boids[j];
          const dx = o.x - b.x, dy = o.y - b.y;
          const dd = dx * dx + dy * dy;
          if (dd < 4200) { cx += o.x; cy += o.y; alx += o.vx; aly += o.vy; cnt++; }
          if (dd < 460) { sepx -= dx; sepy -= dy; }
        }
        if (cnt) {
          b.vx += ((cx / cnt - b.x) * 0.6 + (alx / cnt - b.vx) * 0.95 + sepx * 2.6) * dt;
          b.vy += ((cy / cnt - b.y) * 0.6 + (aly / cnt - b.vy) * 0.95 + sepy * 2.6) * dt;
        }
        b.vx += (W / 2 - b.x) * 0.07 * dt;
        b.vy += (H / 2 - b.y) * 0.07 * dt;
        b.vx *= 0.995; b.vy *= 0.995;
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < 8) { b.x = 8; b.vx = Math.abs(b.vx); }
      if (b.x > W - 8) { b.x = W - 8; b.vx = -Math.abs(b.vx); }
      if (b.y < 8) { b.y = 8; b.vy = Math.abs(b.vy); }
      if (b.y > H - 8) { b.y = H - 8; b.vy = -Math.abs(b.vy); }

      const ang = Math.atan2(b.vy, b.vx);
      const speed = Math.hypot(b.vx, b.vy);
      const size = 4 + Math.min(3, speed * 0.03);
      const hue = 20 + (i / N) * 300;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(size, 0);
      ctx.lineTo(-size * 0.7, size * 0.55);
      ctx.lineTo(-size * 0.7, -size * 0.55);
      ctx.closePath();
      ctx.fillStyle = `hsla(${hue % 360},92%,62%,.88)`;
      ctx.fill();
      ctx.restore();
    }

    if (st.frame % 15 === 0 && read) {
      read.textContent = 'ДРОНОВ: ' + N + ' · ФОРМА: ' + (mode === 'word' ? '«БУДУЩЕЕ»' : 'РОЙ');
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
