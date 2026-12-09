/* ============================================================
   labs.js — interactive 2D canvas widgets
   01 NN grab-training   02 LiDAR/SLAM   03 tremor filter
   04 impedance cobot    05 boids → "БУДУЩЕЕ"
   Each widget: DPR-aware canvas, rAF only while visible,
   prefers-reduced-motion → single static frame.
   ============================================================ */
(function () {
  'use strict';

  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DPR = Math.min(window.devicePixelRatio || 1, 2);

  /* ---------------- shared canvas factory ---------------- */
  function makeLab(canvasId, draw, init) {
    var canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    var ctx = canvas.getContext('2d');
    var st = { canvas: canvas, ctx: ctx, w: 0, h: 0, t: 0, active: false, frame: 0 };
    function resize() {
      var r = canvas.getBoundingClientRect();
      st.w = Math.max(50, r.width); st.h = Math.max(50, r.height);
      canvas.width = Math.round(st.w * DPR);
      canvas.height = Math.round(st.h * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (init) init(st);
      draw(st, 0);
    }
    resize();
    window.addEventListener('resize', resize);
    st.redraw = function () { draw(st, 0); };

    var io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (ents) { st.active = ents[0].isIntersecting; }, { threshold: 0.05 });
      io.observe(canvas);
    } else st.active = true;

    var last = performance.now();
    function loop(now) {
      requestAnimationFrame(loop);
      if (!st.active || document.hidden) { last = now; return; }
      var dt = Math.min((now - last) / 1000, 0.05); last = now;
      st.t += dt; st.frame++;
      draw(st, dt);
    }
    if (!REDUCED) requestAnimationFrame(loop);
    return st;
  }

  function seededRand(seed) {  // mulberry32
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function fitRangeInput(input, out, fmt) {
    if (!input) return;
    var o = out || null;
    function upd() {
      var v = +input.value;
      var max = +input.max || 100, min = +input.min || 0;
      var p = ((v - min) / (max - min)) * 100;
      input.style.setProperty('--fill', p + '%');
      if (o) o.textContent = fmt ? fmt(v) : v;
    }
    input.addEventListener('input', upd); upd();
  }

  /* ============================================================
     01 — NEURAL NET + GRAB TRAINING (industrial)
     ============================================================ */
  (function () {
    var slider = document.getElementById('trainSlider');
    var out = document.getElementById('trainOut');
    var read = document.getElementById('nnRead');
    var lossVal = document.getElementById('lossVal');
    var lossFill = document.getElementById('lossFill');
    fitRangeInput(slider, out);

    var NN = { layers: [4, 6, 5, 2], nodes: [], edges: [] };
    var grab = { trail: [], off: { x: 40, y: -30 }, ang: 0.8, cur: { x: 0, y: 0 } };
    var progress = 0;

    function episodeParams(ep) {
      var rnd = seededRand(ep * 7919 + 13);
      var p = (ep - 1) / 99;
      return { ang: rnd() * Math.PI * 2, mag: Math.pow(1 - p, 1.25), wob: rnd() };
    }
    function lossOf(ep) {
      var p = (ep - 1) / 99;
      var base = Math.pow(1 - p, 1.6);
      var rnd = seededRand(ep * 104729);
      return Math.min(1, base + rnd() * 0.04 + 0.01);
    }

    var lab = makeLab('nnCanvas', function (st, dt) {
      var ctx = st.ctx, W = st.w, H = st.h;
      ctx.clearRect(0, 0, W, H);

      var ep = slider ? +slider.value : 1;
      progress = (ep - 1) / 99;

      /* ---- left: grab scene ---- */
      var gW = W * 0.52, gH = H;
      var cx = gW * 0.5, cy = gH * 0.52;
      var targetR = Math.min(gW, gH) * 0.055;

      var prm = episodeParams(ep);
      var goalX = cx + Math.cos(prm.ang) * prm.mag * gW * 0.33;
      var goalY = cy + Math.sin(prm.ang) * prm.mag * gH * 0.3;

      // ease gripper to its goal
      grab.cur.x += (goalX - grab.cur.x) * Math.min(1, dt * 6);
      grab.cur.y += (goalY - grab.cur.y) * Math.min(1, dt * 6);
      if (REDUCED) { grab.cur.x = goalX; grab.cur.y = goalY; }

      grab.trail.push({ x: grab.cur.x, y: grab.cur.y });
      if (grab.trail.length > 60) grab.trail.shift();

      // table
      ctx.strokeStyle = 'rgba(155,163,199,.25)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(gW * 0.08, cy + targetR * 3.2); ctx.lineTo(gW * 0.92, cy + targetR * 3.2); ctx.stroke();

      // part (target)
      var reached = Math.hypot(grab.cur.x - cx, grab.cur.y - cy) < targetR * 1.1;
      ctx.beginPath(); ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(139,92,246,.18)'; ctx.fill();
      ctx.strokeStyle = reached ? '#37E6D4' : 'rgba(139,92,246,.8)';
      ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fillStyle = '#8B5CF6'; ctx.fill();

      // trail
      if (grab.trail.length > 2) {
        ctx.beginPath();
        ctx.moveTo(grab.trail[0].x, grab.trail[0].y);
        for (var i = 1; i < grab.trail.length; i++) ctx.lineTo(grab.trail[i].x, grab.trail[i].y);
        ctx.strokeStyle = 'rgba(255,106,0,.5)'; ctx.lineWidth = 1.4; ctx.stroke();
      }

      // gripper cross
      var gx = grab.cur.x, gy = grab.cur.y, gs = targetR * 0.9;
      ctx.strokeStyle = reached ? '#37E6D4' : '#FF6A00';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(gx - gs, gy); ctx.lineTo(gx - gs * 0.3, gy);
      ctx.moveTo(gx + gs * 0.3, gy); ctx.lineTo(gx + gs, gy);
      ctx.moveTo(gx, gy - gs); ctx.lineTo(gx, gy - gs * 0.3);
      ctx.moveTo(gx, gy + gs * 0.3); ctx.lineTo(gx, gy + gs);
      ctx.stroke();
      if (reached) {
        ctx.beginPath(); ctx.arc(gx, gy, gs * 1.7, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(55,230,212,.6)'; ctx.lineWidth = 1.2; ctx.stroke();
      }

      /* ---- right: neural network ---- */
      var nx0 = gW + (W - gW) * 0.12, nx1 = W - (W - gW) * 0.12;
      var nyTop = H * 0.18, nyBot = H * 0.86;
      if (!NN.built || NN.w !== W || NN.h !== H) {
        NN.nodes = []; NN.edges = []; NN.built = true; NN.w = W; NN.h = H;
        NN.layers.forEach(function (cnt, li) {
          var x = nx0 + (nx1 - nx0) * (li / (NN.layers.length - 1));
          for (var n = 0; n < cnt; n++) {
            var y = nyTop + (nyBot - nyTop) * (cnt === 1 ? 0.5 : n / (cnt - 1));
            NN.nodes.push({ x: x, y: y, l: li });
          }
        });
        // connect consecutive layers
        var byLayer = NN.layers.map(function (cnt, li) {
          return NN.nodes.filter(function (n) { return n.l === li; });
        });
        for (var L = 0; L < byLayer.length - 1; L++) {
          byLayer[L].forEach(function (a) {
            byLayer[L + 1].forEach(function (b) { NN.edges.push({ a: a, b: b, ph: Math.random() * Math.PI * 2 }); });
          });
        }
      }
      var act = 0.25 + progress * 0.75;
      NN.edges.forEach(function (e) {
        var pulse = 0.5 + 0.5 * Math.sin(st.t * 2.2 + e.ph);
        if (pulse > 1 - act * 0.55) {
          ctx.beginPath(); ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y);
          ctx.strokeStyle = 'rgba(255,106,0,' + (0.05 + pulse * 0.22 * act).toFixed(3) + ')';
          ctx.lineWidth = 1; ctx.stroke();
        }
      });
      NN.nodes.forEach(function (n) {
        var gl = 0.4 + 0.6 * Math.abs(Math.sin(st.t * 1.8 + n.x * 0.02 + n.y * 0.03));
        ctx.beginPath(); ctx.arc(n.x, n.y, 3.2 + gl * 2.2 * act, 0, Math.PI * 2);
        ctx.fillStyle = n.l === NN.layers.length - 1
          ? 'rgba(55,230,212,' + (0.45 + 0.5 * gl).toFixed(2) + ')'
          : 'rgba(242,244,255,' + (0.3 + 0.6 * gl * act).toFixed(2) + ')';
        ctx.fill();
      });

      /* ---- HUD text ---- */
      if (st.frame % 10 === 0) {
        if (read) read.textContent = 'ЭПИЗОД ' + ep + ' / 100' + (reached ? ' · ЗАХВАТ' : ' · ПРОМАХ');
        var loss = lossOf(ep);
        if (lossVal) lossVal.textContent = 'L ≈ ' + loss.toFixed(3);
        if (lossFill) lossFill.style.width = (loss * 100).toFixed(1) + '%';
      }
    });
  })();

  /* ============================================================
     02 — LIDAR / SLAM (service)
     ============================================================ */
  (function () {
    var read = document.getElementById('lidarRead');
    var btnReset = document.getElementById('lidarReset');
    var btnScan = document.getElementById('lidarScan');
    if (!document.getElementById('lidarCanvas')) return;

    var st = { scanOn: true, points: [], raw: { x: 0, y: 0 }, smooth: { x: 0, y: 0 }, init: false };

    var lab = makeLab('lidarCanvas', function (s, dt) {
      var ctx = s.ctx, W = s.w, H = s.h;
      ctx.clearRect(0, 0, W, H);

      // robot pose (wander)
      if (!st.init) {
        st.robot = { x: W * 0.32, y: H * 0.6, a: 0 };
        st.obstacles = [];
        for (var k = 0; k < 4; k++) st.obstacles.push({ x: W * (0.15 + Math.random() * 0.7), y: H * (0.15 + Math.random() * 0.7), r: 16 + Math.random() * 26 });
        st.init = true;
      }
      var robot = st.robot;
      robot.a += dt * 0.35;
      var tx = W * 0.5 + Math.cos(robot.a * 0.7) * W * 0.26;
      var ty = H * 0.5 + Math.sin(robot.a * 0.53) * H * 0.24;
      robot.x += (tx - robot.x) * Math.min(1, dt * 0.9);
      robot.y += (ty - robot.y) * Math.min(1, dt * 0.9);

      // noisy raw estimate + kalman-smoothed
      var n = (Math.random() - 0.5) * 12;
      var n2 = (Math.random() - 0.5) * 12;
      st.raw.x = robot.x + n; st.raw.y = robot.y + n2;
      if (!st.smooth.init) { st.smooth.x = robot.x; st.smooth.y = robot.y; st.smooth.init = true; }
      var K = 0.16;
      st.smooth.x += K * (st.raw.x - st.smooth.x);
      st.smooth.y += K * (st.raw.y - st.smooth.y);

      // lidar scan
      if (st.scanOn && !REDUCED) {
        var rays = 90, maxR = Math.min(W, H) * 0.42;
        var baseA = (st.t * 1.9) % (Math.PI * 2);
        for (var ri = 0; ri < rays; ri++) {
          var a = baseA + (ri / rays) * Math.PI * 2;
          var hit = maxR;
          for (var rr = 6; rr < maxR; rr += 5) {
            var px = robot.x + Math.cos(a) * rr, py = robot.y + Math.sin(a) * rr;
            var stop = false;
            for (var oi = 0; oi < st.obstacles.length; oi++) {
              var ob = st.obstacles[oi];
              if ((px - ob.x) * (px - ob.x) + (py - ob.y) * (py - ob.y) < ob.r * ob.r) { stop = true; break; }
            }
            if (px < 4 || px > W - 4 || py < 4 || py > H - 4) { hit = rr; stop = true; break; }
            if (stop) { hit = rr; break; }
          }
          if (hit < maxR - 1) {
            st.points.push({ x: robot.x + Math.cos(a) * hit, y: robot.y + Math.sin(a) * hit, t: st.t });
            if (st.points.length > 2600) st.points.splice(0, st.points.length - 2600);
          }
        }
      }

      // draw obstacles
      st.obstacles.forEach(function (ob) {
        ctx.beginPath(); ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(139,92,246,.16)'; ctx.fill();
        ctx.strokeStyle = 'rgba(139,92,246,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
      });

      // draw point cloud
      var now = st.t;
      for (var pi = 0; pi < st.points.length; pi++) {
        var p = st.points[pi];
        var age = Math.min(1, (now - p.t) / 9);
        var al = 0.85 - age * 0.65;
        ctx.fillStyle = 'rgba(55,230,212,' + al.toFixed(2) + ')';
        ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
      }

      // raw vs smooth estimate link
      ctx.strokeStyle = 'rgba(255,61,138,.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(st.raw.x, st.raw.y); ctx.lineTo(st.smooth.x, st.smooth.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,61,138,.9)';
      ctx.strokeRect(st.raw.x - 3, st.raw.y - 3, 6, 6);

      // robot triangle
      ctx.save();
      ctx.translate(robot.x, robot.y); ctx.rotate(Math.atan2(ty - robot.y, tx - robot.x));
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, 5); ctx.lineTo(-6, -5); ctx.closePath();
      ctx.fillStyle = '#FF6A00'; ctx.fill();
      ctx.restore();

      // smoothed pose cross
      ctx.strokeStyle = '#37E6D4'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(st.smooth.x - 8, st.smooth.y); ctx.lineTo(st.smooth.x + 8, st.smooth.y);
      ctx.moveTo(st.smooth.x, st.smooth.y - 8); ctx.lineTo(st.smooth.x, st.smooth.y + 8);
      ctx.stroke();

      if (s.frame % 12 === 0 && read) read.textContent = 'ТОЧЕК: ' + st.points.length;
    });

    // click = add obstacle
    var cv = document.getElementById('lidarCanvas');
    cv.addEventListener('pointerdown', function (e) {
      var r = cv.getBoundingClientRect();
      st.obstacles.push({ x: e.clientX - r.left, y: e.clientY - r.top, r: 12 + Math.random() * 14 });
    });
    if (btnReset) btnReset.addEventListener('click', function () {
      st.points = []; st.obstacles = [];
      for (var k = 0; k < 4; k++) st.obstacles.push({ x: lab.w * (0.15 + Math.random() * 0.7), y: lab.h * (0.15 + Math.random() * 0.7), r: 16 + Math.random() * 26 });
    });
    if (btnScan) btnScan.addEventListener('click', function () {
      st.scanOn = !st.scanOn;
      btnScan.textContent = 'СКАНИРОВАНИЕ: ' + (st.scanOn ? 'ВКЛ' : 'ВЫКЛ');
      btnScan.classList.toggle('active', st.scanOn);
    });
  })();

  /* ============================================================
     03 — TREMOR FILTER + JACOBIAN (medical)
     ============================================================ */
  (function () {
    var slider = document.getElementById('tremorSlider');
    var out = document.getElementById('tremorOut');
    var read = document.getElementById('tremorRead');
    var jcells = {};
    document.querySelectorAll('#jacobianGrid b[data-j]').forEach(function (b) { jcells[b.getAttribute('data-j')] = b; });
    fitRangeInput(slider, out, function (v) { return v + '%'; });
    if (!document.getElementById('tremorCanvas')) return;

    var m = { x: 0, y: 0, has: false, smx: 0, smy: 0 };
    var trailRaw = [], trailSm = [];
    var lastJ = {};

    var lab = makeLab('tremorCanvas', function (s, dt) {
      var ctx = s.ctx, W = s.w, H = s.h;
      ctx.clearRect(0, 0, W, H);

      var target;
      if (!m.has) {  // autonomous demo target
        target = {
          x: W * 0.5 + Math.sin(s.t * 0.9) * W * 0.3,
          y: H * 0.5 + Math.sin(s.t * 0.62 + 1.4) * H * 0.26
        };
      } else target = { x: m.x, y: m.y };

      var strength = slider ? (+slider.value / 100) : 0.55;
      var A = 10 + strength * 26;
      var raw = {
        x: target.x + (Math.sin(s.t * 13.7) * 0.55 + Math.sin(s.t * 27.1 + 1.7) * 0.3 + Math.sin(s.t * 41.3) * 0.15) * A,
        y: target.y + (Math.cos(s.t * 15.3) * 0.5 + Math.cos(s.t * 29.7 + 0.6) * 0.32 + Math.cos(s.t * 43.1) * 0.18) * A
      };
      // smoothed = strong low-pass on raw
      var k = REDUCED ? 1 : Math.min(1, dt * 14);
      m.smx += (raw.x - m.smx) * k;
      m.smy += (raw.y - m.smy) * k;
      if (REDUCED) { m.smx = raw.x; m.smy = raw.y; }

      trailRaw.push(raw); trailSm.push({ x: m.smx, y: m.smy });
      if (trailRaw.length > 70) trailRaw.shift();
      if (trailSm.length > 70) trailSm.shift();

      function path(tr, color, w) {
        if (tr.length < 2) return;
        ctx.beginPath(); ctx.moveTo(tr[0].x, tr[0].y);
        for (var i = 1; i < tr.length; i++) ctx.lineTo(tr[i].x, tr[i].y);
        ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
      }
      path(trailRaw, 'rgba(255,106,0,.75)', 1.4);
      path(trailSm, '#37E6D4', 2.4);

      // end effector crosshair
      ctx.strokeStyle = '#37E6D4'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(m.smx - 9, m.smy); ctx.lineTo(m.smx - 3, m.smy);
      ctx.moveTo(m.smx + 3, m.smy); ctx.lineTo(m.smx + 9, m.smy);
      ctx.moveTo(m.smx, m.smy - 9); ctx.lineTo(m.smx, m.smy - 3);
      ctx.moveTo(m.smx, m.smy + 3); ctx.lineTo(m.smx, m.smy + 9);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(target.x, target.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(242,244,255,.5)'; ctx.fill();

      // jacobian values from smoothed pose
      if (s.frame % 6 === 0) {
        var q = { x: m.smx - W / 2, y: m.smy - H / 2 };
        var J = {
          '11': 1 - 0.3 * Math.sin(q.x * 0.012),
          '12': 0.2 * Math.cos(q.y * 0.014),
          '13': 0.05 * Math.sin(q.x * 0.02 + q.y * 0.01),
          '21': 0.25 * Math.sin(q.y * 0.016),
          '22': 1 - 0.3 * Math.cos(q.x * 0.011),
          '23': 0.08 * Math.cos((q.x + q.y) * 0.013)
        };
        Object.keys(J).forEach(function (key) {
          var b = jcells[key]; if (!b) return;
          var val = J[key], txt = (val >= 0 ? '+' : '') + val.toFixed(2);
          var changed = lastJ[key] !== undefined && Math.abs(val - lastJ[key]) > 0.02;
          if (b.textContent !== txt) b.textContent = txt;
          b.classList.toggle('hot', changed);
          lastJ[key] = val;
        });
        var dev = Math.hypot(raw.x - m.smx, raw.y - m.smy);
        if (read) read.textContent = 'СГЛАЖЕНО · ОТКЛОНЕНИЕ ' + dev.toFixed(0) + ' PX';
      }
    });

    var cv = document.getElementById('tremorCanvas');
    cv.addEventListener('pointermove', function (e) {
      var r = cv.getBoundingClientRect();
      m.x = e.clientX - r.left; m.y = e.clientY - r.top; m.has = true;
    });
    cv.addEventListener('pointerleave', function () { m.has = false; });
  })();

  /* ============================================================
     04 — IMPEDANCE COBOT (HRI)
     ============================================================ */
  (function () {
    var stiff = document.getElementById('stiffSlider');
    var damp = document.getElementById('dampSlider');
    var sOut = document.getElementById('stiffOut');
    var dOut = document.getElementById('dampOut');
    var read = document.getElementById('hriRead');
    fitRangeInput(stiff, sOut); fitRangeInput(damp, dOut);
    if (!document.getElementById('hriCanvas')) return;

    var mm = { x: 0, y: 0, has: false };

    var lab = makeLab('hriCanvas', function (s, dt) {
      var ctx = s.ctx, W = s.w, H = s.h;
      ctx.clearRect(0, 0, W, H);

      if (!s.arm) s.arm = { x: W * 0.55, y: H * 0.5, vx: 0, vy: 0, t: 0 };
      if (!mm.has) {  // autonomous hand path
        mm.x = W * 0.32 + Math.sin(s.t * 0.8) * W * 0.2;
        mm.y = H * 0.5 + Math.sin(s.t * 1.13 + 2) * H * 0.26;
      }
      s.arm.t += dt;

      var baseX = W * 0.82, baseY = H * 0.5;
      var home = { x: W * 0.62, y: H * 0.5 };
      var Kd = 0.02 + (+stiff.value / 100) * 0.16;
      var Bd = 0.03 + (+damp.value / 100) * 0.22;
      var Rz = Math.min(W, H) * 0.3;   // safety zone radius

      // forces: spring to home + cursor repulsion
      var fx = -Kd * (s.arm.x - home.x) * 60 - Bd * s.arm.vx * 30;
      var fy = -Kd * (s.arm.y - home.y) * 60 - Bd * s.arm.vy * 30;
      var ddx = s.arm.x - mm.x, ddy = s.arm.y - mm.y;
      var dist = Math.hypot(ddx, ddy) || 1;
      var F = 0;
      if (dist < Rz) {
        var closeness = 1 - dist / Rz;
        F = closeness * 900;
        fx += (ddx / dist) * F;
        fy += (ddy / dist) * F;
      }
      s.arm.vx += fx * dt; s.arm.vy += fy * dt;
      s.arm.vx *= (1 - Math.min(0.9, Bd * dt * 8)); s.arm.vy *= (1 - Math.min(0.9, Bd * dt * 8));
      s.arm.x += s.arm.vx * dt * 3; s.arm.y += s.arm.vy * dt * 3;
      // bounds
      s.arm.x = Math.max(30, Math.min(W - 30, s.arm.x));
      s.arm.y = Math.max(30, Math.min(H - 30, s.arm.y));

      // safety zone around cursor
      var zoneA = mm.has ? Math.max(0.08, (1 - dist / Rz) * 0.5) : 0.2;
      ctx.beginPath(); ctx.arc(mm.x, mm.y, Rz, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,61,138,' + (zoneA * 0.7).toFixed(2) + ')';
      ctx.setLineDash([5, 7]); ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(mm.x, mm.y, Rz * (0.9 + Math.sin(s.t * 2.4) * 0.04), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,61,138,' + (zoneA * 0.1).toFixed(2) + ')'; ctx.fill();

      // human hand cursor
      ctx.beginPath(); ctx.arc(mm.x, mm.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#FF3D8A'; ctx.fill();
      ctx.beginPath(); ctx.arc(mm.x, mm.y, 16, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,61,138,.5)'; ctx.lineWidth = 1.4; ctx.stroke();

      // cobot: base + two links to effector via mid joint
      var midx = (baseX + s.arm.x) / 2 + 26 * Math.sin(s.arm.t * 0.9);
      var midy = (baseY + s.arm.y) / 2 - 30;
      ctx.strokeStyle = 'rgba(139,92,246,.9)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.lineTo(midx, midy); ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(midx, midy); ctx.lineTo(s.arm.x, s.arm.y); ctx.stroke();
      ctx.beginPath(); ctx.arc(baseX, baseY, 9, 0, Math.PI * 2); ctx.fillStyle = '#8B5CF6'; ctx.fill();
      ctx.beginPath(); ctx.arc(midx, midy, 6, 0, Math.PI * 2); ctx.fillStyle = '#8B5CF6'; ctx.fill();
      // effector glow
      var glow = Math.min(1, F / 500);
      ctx.beginPath(); ctx.arc(s.arm.x, s.arm.y, 8 + glow * 8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(55,230,212,' + (0.5 + glow * 0.4).toFixed(2) + ')'; ctx.fill();

      if (s.frame % 8 === 0 && read) read.textContent = 'СИЛА: ' + F.toFixed(0) + ' Н';
    });

    var cv = document.getElementById('hriCanvas');
    cv.addEventListener('pointermove', function (e) {
      var r = cv.getBoundingClientRect();
      mm.x = e.clientX - r.left; mm.y = e.clientY - r.top; mm.has = true;
    });
    cv.addEventListener('pointerleave', function () { mm.has = false; });
  })();

  /* ============================================================
     05 — BOIDS → «БУДУЩЕЕ» (future)
     ============================================================ */
  (function () {
    var read = document.getElementById('boidsRead');
    var cv = document.getElementById('boidsCanvas');
    if (!cv) return;

    var N = 220;
    var boids = [];
    var wordPts = [];
    var mode = 'flock';
    var lab = makeLab('boidsCanvas', function (s, dt) {
      var ctx = s.ctx, W = s.w, H = s.h;
      ctx.clearRect(0, 0, W, H);

      if (!s.inited) {
        s.inited = true;
        for (var i = 0; i < N; i++) {
          boids.push({
            x: Math.random() * W, y: Math.random() * H,
            vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60,
            tg: i
          });
        }
      }
      if (!s.ptsW || s.ptsW !== W || s.ptsH !== H) {
        // sample the word pixels
        var off = document.createElement('canvas');
        off.width = W; off.height = H;
        var octx = off.getContext('2d');
        var fs = Math.min(W * 0.22, H * 0.52);
        octx.font = '800 ' + fs + 'px Unbounded, Arial, sans-serif';
        octx.textAlign = 'center'; octx.textBaseline = 'middle';
        octx.fillStyle = '#fff';
        octx.fillText('БУДУЩЕЕ', W / 2, H / 2);
        var img = octx.getImageData(0, 0, W, H).data;
        wordPts = [];
        for (var yy = 0; yy < H; yy += 5) {
          for (var xx = 0; xx < W; xx += 5) {
            if (img[(yy * W + xx) * 4 + 3] > 128) wordPts.push({ x: xx, y: yy });
          }
        }
        // shuffle so 220 boids spread evenly over glyph pixels
        for (var sh = wordPts.length - 1; sh > 0; sh--) {
          var sw = (Math.random() * (sh + 1)) | 0;
          var tmp = wordPts[sh]; wordPts[sh] = wordPts[sw]; wordPts[sw] = tmp;
        }
        s.ptsW = W; s.ptsH = H;
      }

      // physics
      for (var i = 0; i < N; i++) {
        var b = boids[i];
        if (mode === 'word' && wordPts.length) {
          var tp = wordPts[b.tg % wordPts.length];
          var dx = tp.x - b.x, dy = tp.y - b.y;
          b.vx += dx * 2.2 * dt; b.vy += dy * 2.2 * dt;
          // mild separation
          for (var j = 0; j < N; j += 7) {
            if (j === i) continue;
            var o = boids[j];
            var sx = b.x - o.x, sy = b.y - o.y;
            var sd = sx * sx + sy * sy;
            if (sd < 110 && sd > 0.01) { var f = 26 / sd; b.vx += sx * f * dt * 8; b.vy += sy * f * dt * 8; }
          }
          b.vx *= 0.92; b.vy *= 0.92;
        } else {
          // classic boids within bounds
          var cx = 0, cy = 0, alx = 0, aly = 0, sep = 0, sepx = 0, sepy = 0, cnt = 0;
          for (var j2 = 0; j2 < N; j2++) {
            if (j2 === i) continue;
            var o2 = boids[j2];
            var ddx = o2.x - b.x, ddy = o2.y - b.y;
            var dd = ddx * ddx + ddy * ddy;
            if (dd < 3600) { cx += o2.x; cy += o2.y; alx += o2.vx; aly += o2.vy; cnt++; }
            if (dd < 420) { sep++; sepx -= ddx; sepy -= ddy; }
          }
          if (cnt) {
            b.vx += ((cx / cnt - b.x) * 0.55 + (alx / cnt - b.vx) * 0.9 + sepx * 2.4) * dt;
            b.vy += ((cy / cnt - b.y) * 0.55 + (aly / cnt - b.vy) * 0.9 + sepy * 2.4) * dt;
          }
          // gentle center pull
          b.vx += (W / 2 - b.x) * 0.06 * dt;
          b.vy += (H / 2 - b.y) * 0.06 * dt;
          b.vx *= 0.995; b.vy *= 0.995;
        }
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < 8) { b.x = 8; b.vx = Math.abs(b.vx); }
        if (b.x > W - 8) { b.x = W - 8; b.vx = -Math.abs(b.vx); }
        if (b.y < 8) { b.y = 8; b.vy = Math.abs(b.vy); }
        if (b.y > H - 8) { b.y = H - 8; b.vy = -Math.abs(b.vy); }

        // draw
        var ang = Math.atan2(b.vy, b.vx);
        var speed = Math.hypot(b.vx, b.vy);
        var size = 4 + Math.min(3, speed * 0.03);
        var hue = 24 + (i / N) * 300;  // orange → pink → violet → cyan
        ctx.save();
        ctx.translate(b.x, b.y); ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(size, 0); ctx.lineTo(-size * 0.7, size * 0.55); ctx.lineTo(-size * 0.7, -size * 0.55);
        ctx.closePath();
        ctx.fillStyle = 'hsla(' + (hue % 360) + ',90%,62%,.85)';
        ctx.fill();
        ctx.restore();
      }

      if (s.frame % 15 === 0 && read) {
        read.textContent = 'ДРОНОВ: ' + N + ' · ФОРМА: ' + (mode === 'word' ? '«БУДУЩЕЕ»' : 'РОЙ');
      }
    });

    cv.addEventListener('pointerenter', function () { mode = 'word'; });
    cv.addEventListener('pointerleave', function () { mode = 'flock'; });
    cv.addEventListener('pointerdown', function () { mode = mode === 'word' ? 'flock' : 'word'; });
  })();

})();
