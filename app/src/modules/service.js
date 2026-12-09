// service.js — полноэкранное видео Spot + наложение LiDAR-облака (Canvas 2D, screen-blend)
export function initService() {
  const canvas = document.getElementById('lidarCanvas');
  const section = document.getElementById('service');
  if (!canvas || !section) return;

  const ctx = canvas.getContext('2d');
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const st = { w: 0, h: 0, points: [], active: false, t: 0 };

  function resize() {
    const r = section.getBoundingClientRect();
    st.w = Math.max(50, r.width); st.h = Math.max(50, r.height);
    canvas.width = Math.round(st.w * DPR);
    canvas.height = Math.round(st.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  // препятствия-зоны (экранные проценты) для правдоподобного луча
  const obstacles = [
    { x: 0.22, y: 0.3, r: 90 }, { x: 0.72, y: 0.62, r: 120 }, { x: 0.5, y: 0.18, r: 70 }
  ].map((o) => ({ ...o }));

  new IntersectionObserver((e) => { st.active = e[0].isIntersecting; }, { threshold: 0.05 }).observe(section);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function frame(dt) {
    st.t += dt;
    const W = st.w, H = st.h;
    const cx = W * 0.5 + Math.sin(st.t * 0.22) * W * 0.1;
    const cy = H * 0.55 + Math.cos(st.t * 0.17) * H * 0.08;
    const maxR = Math.min(W, H) * 0.55;

    // луч-развёртка
    const rays = 70;
    const baseA = (st.t * 1.6) % (Math.PI * 2);
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < rays; i++) {
      const a = baseA + (i / rays) * Math.PI * 2;
      let hit = maxR;
      for (const ob of obstacles) {
        const ox = ob.x * W, oy = ob.y * H;
        // пересечение луча с окружностью
        const fx = cx - ox, fy = cy - oy;
        const b = 2 * (Math.cos(a) * fx + Math.sin(a) * fy);
        const c = fx * fx + fy * fy - ob.r * ob.r;
        const disc = b * b - 4 * c;
        if (disc >= 0) {
          const tHit = (-b - Math.sqrt(disc)) / 2;
          if (tHit > 0 && tHit < hit) hit = tHit;
        }
      }
      // точки на границе стен (края экрана) и препятствий
      const px = cx + Math.cos(a) * hit, py = cy + Math.sin(a) * hit;
      const edge = px < 6 || px > W - 6 || py < 6 || py > H - 6;
      if (hit < maxR - 1 || edge) {
        st.points.push({ x: px, y: py, t: st.t });
      }
    }
    if (st.points.length > 2400) st.points.splice(0, st.points.length - 2400);

    // облако точек
    for (const p of st.points) {
      const age = Math.min(1, (st.t - p.t) / 8);
      const al = 0.75 - age * 0.6;
      ctx.fillStyle = `rgba(0,217,255,${al.toFixed(2)})`;
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }

    // развёртка-линия
    ctx.strokeStyle = 'rgba(255,77,0,.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(baseA) * maxR, cy + Math.sin(baseA) * maxR);
    ctx.stroke();

    // сенсор
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ff4d00'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, 11 + Math.sin(st.t * 3) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,77,0,.4)'; ctx.lineWidth = 1; ctx.stroke();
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
