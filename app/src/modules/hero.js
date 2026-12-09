// hero.js — WebGL: 1600 частиц (GLSL) формируют силуэт Spot, видео Spot под ними,
// курсор расталкивает частицы. Шейдеры: vertex + fragment (кастомные).
import * as THREE from 'three';
import { gsap, REDUCED, DPR } from '../main.js';

export function initHero() {
  const canvas = document.getElementById('heroCanvas');
  const hero = document.getElementById('hero');
  if (!canvas || !hero) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    canvas.style.display = 'none';
    return;
  }
  renderer.setPixelRatio(DPR);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
  camera.position.set(0, 0, 9);

  /* ---------- силуэт Spot на офскрин-канвасе → целевые точки ---------- */
  const SPOT_W = 300, SPOT_H = 170;
  const off = document.createElement('canvas');
  off.width = SPOT_W; off.height = SPOT_H;
  const octx = off.getContext('2d');
  octx.fillStyle = '#fff';
  // корпус
  roundRect(octx, 70, 62, 150, 46, 18);
  // голова
  roundRect(octx, 200, 48, 52, 40, 12);
  // сенсорная мачта
  octx.fillRect(228, 30, 10, 20);
  // ноги (4, двухсегментные)
  const legs = [[88, 106], [126, 106], [168, 106], [196, 106]];
  for (const [lx, ly] of legs) {
    octx.fillRect(lx, ly, 13, 26);          // бедро
    octx.fillRect(lx + 2, ly + 24, 11, 28); // голень
    roundRect(octx, lx - 4, ly + 50, 24, 9, 4); // стопа
  }
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath(); c.fill();
  }

  const targets = [];
  const img = octx.getImageData(0, 0, SPOT_W, SPOT_H).data;
  for (let y = 0; y < SPOT_H; y += 3) {
    for (let x = 0; x < SPOT_W; x += 3) {
      if (img[(y * SPOT_W + x) * 4 + 3] > 128) {
        targets.push(new THREE.Vector3(
          (x / SPOT_W - 0.5) * 8.4,
          -(y / SPOT_H - 0.5) * 4.8 + 0.15,
          (Math.random() - 0.5) * 0.4
        ));
      }
    }
  }
  const COUNT = Math.min(targets.length * 2, 1600);

  /* ---------- геометрия частиц ---------- */
  const pGeo = new THREE.BufferGeometry();
  const startPos = new Float32Array(COUNT * 3);
  const targetPos = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    startPos[i * 3 + 0] = (Math.random() - 0.5) * 18;
    startPos[i * 3 + 1] = (Math.random() - 0.5) * 11;
    startPos[i * 3 + 2] = (Math.random() - 0.5) * 6 - 1;
    const t = targets[i % targets.length];
    targetPos[i * 3 + 0] = t.x; targetPos[i * 3 + 1] = t.y; targetPos[i * 3 + 2] = t.z;
    seeds[i] = Math.random();
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(startPos, 3));
  pGeo.setAttribute('aTarget', new THREE.BufferAttribute(targetPos, 3));
  pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  /* ---------- GLSL ---------- */
  const uniforms = {
    uTime: { value: 0 },
    uForm: { value: REDUCED ? 1 : 0 },
    uMouse: { value: new THREE.Vector3(99, 99, 0) },
    uPixelRatio: { value: DPR }
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute float aSeed;
      attribute vec3 aTarget;
      uniform float uTime;
      uniform float uForm;
      uniform vec3 uMouse;
      uniform float uPixelRatio;
      varying float vSeed;
      varying float vFade;
      void main() {
        vec3 pos = mix(position, aTarget, uForm);
        float t = uTime;
        float drift = (1.0 - uForm * 0.55);
        pos.x += sin(t * 0.6 + aSeed * 71.0) * 0.14 * drift;
        pos.y += cos(t * 0.5 + aSeed * 131.0) * 0.14 * drift;
        pos.z += sin(t * 0.4 + aSeed * 37.0) * 0.2 * drift;

        // отталкивание от курсора (в плоскости XY)
        vec2 dm = pos.xy - uMouse.xy;
        float d = length(dm);
        float push = smoothstep(1.7, 0.0, d) * 0.95;
        pos.xy += (dm / max(d, 0.0001)) * push;

        vSeed = aSeed;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (2.0 + fract(aSeed * 3.7) * 2.6) * uPixelRatio * (3.4 / -mv.z);
        vFade = smoothstep(26.0, 6.0, -mv.z);
      }
    `,
    fragmentShader: /* glsl */`
      varying float vSeed;
      varying float vFade;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        float a = smoothstep(0.5, 0.06, d);
        vec3 orange = vec3(1.0, 0.302, 0.0);
        vec3 cyan = vec3(0.0, 0.851, 1.0);
        vec3 col = mix(orange, cyan, fract(vSeed * 5.13));
        gl_FragColor = vec4(col, a * (0.4 + 0.6 * vFade));
      }
    `
  });

  const points = new THREE.Points(pGeo, material);
  scene.add(points);

  /* ---------- мышь ---------- */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const hasPointer = window.matchMedia('(pointer:fine)').matches;
  window.addEventListener('pointermove', (e) => {
    if (!hasPointer) return;
    mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.ty = -((e.clientY / window.innerHeight) * 2 - 1);
    // экран → мир (приближение для z=0)
    const vFOV = camera.fov * Math.PI / 180;
    const worldH = 2 * Math.tan(vFOV / 2) * camera.position.z;
    const worldW = worldH * camera.aspect;
    uniforms.uMouse.value.set(mouse.tx * worldW / 2, mouse.ty * worldH / 2, 0);
  }, { passive: true });

  /* ---------- размер ---------- */
  function resize() {
    const w = hero.clientWidth, h = hero.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  /* ---------- скролл-параллакс ---------- */
  let scrollP = 0;
  if (window.ScrollTrigger) {
    window.ScrollTrigger.create({
      trigger: hero, start: 'top top', end: 'bottom top', scrub: true,
      onUpdate: (self) => { scrollP = self.progress; }
    });
  }

  /* ---------- видимость ---------- */
  let visible = true;
  new IntersectionObserver((ents) => { visible = ents[0].isIntersecting; }, { threshold: 0.02 }).observe(hero);

  /* ---------- форма собирается после прелоадера ---------- */
  if (!REDUCED) {
    setTimeout(() => gsap.to(uniforms.uForm, { value: 1, duration: 2.6, ease: 'power2.inOut' }), 1400);
  }

  /* ---------- цикл ---------- */
  const clock = new THREE.Clock();
  function tick() {
    requestAnimationFrame(tick);
    if (!visible || document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    uniforms.uTime.value += dt;

    mouse.x += (mouse.tx - mouse.x) * 0.06;
    mouse.y += (mouse.ty - mouse.y) * 0.06;

    camera.position.x += (mouse.x * 0.5 - camera.position.x) * 0.05;
    camera.position.y += (mouse.y * 0.3 - scrollP * 0.9 - camera.position.y) * 0.05;
    camera.position.z += (9 + scrollP * 2.4 - camera.position.z) * 0.05;
    camera.lookAt(0, -scrollP * 0.4, 0);

    points.rotation.z = Math.sin(uniforms.uTime.value * 0.15) * 0.02;

    renderer.render(scene, camera);
  }
  if (REDUCED) {
    renderer.render(scene, camera);
  } else {
    tick();
  }
}
