// hri.js — 3D-робот (RobotExpressive.glb через GLTFLoader + DRACOLoader):
// пружинный «отскок» от курсора + зона безопасности
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { REDUCED, DPR } from '../main.js';

export function initHRI() {
  const canvas = document.getElementById('hriCanvas');
  const section = document.getElementById('hri');
  const read = document.getElementById('hriRead');
  if (!canvas || !section) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (e) { canvas.style.display = 'none'; return; }
  renderer.setPixelRatio(DPR);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
  camera.position.set(0, 1.4, 6.2);
  camera.lookAt(0, 0.9, 0);

  scene.add(new THREE.AmbientLight(0x505878, 1.1));
  const key = new THREE.DirectionalLight(0xbfd0ff, 1.0); key.position.set(-4, 6, 4); scene.add(key);
  const rim = new THREE.PointLight(0x00d9ff, 1.6, 18, 2); rim.position.set(3.4, 1, 3); scene.add(rim);
  const warm = new THREE.PointLight(0xff4d00, 1.2, 16, 2); warm.position.set(-3, 0.5, 2.5); scene.add(warm);

  const floor = new THREE.GridHelper(14, 28, 0x232842, 0x141830);
  floor.position.y = -0.02; scene.add(floor);

  // зона безопасности вокруг курсора
  const zone = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0x00d9ff, wireframe: true, transparent: true, opacity: 0.16 })
  );
  zone.visible = false;
  scene.add(zone);

  // пружинная точка робота
  const home = new THREE.Vector3(0.9, 0, 0);
  const pos = home.clone();
  const vel = new THREE.Vector3();
  let F = 0;

  // курсор → точка на плоскости z=0
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const cursorPt = new THREE.Vector3(99, 99, 0);
  const ndc = new THREE.Vector2();
  let hasCursor = false;

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    raycaster.setFromCamera(ndc, camera);
    raycaster.ray.intersectPlane(plane, cursorPt);
    hasCursor = true;
  });
  canvas.addEventListener('pointerleave', () => { hasCursor = false; });

  /* ---------- GLB ---------- */
  let mixer = null;
  const draco = new DRACOLoader();
  // dev-сервер: public/ отдаётся в корне; сборка: dist/assets/*.js → ../draco/
  // (слэш на конце обязателен — DRACOLoader приклеивает имена файлов напрямую)
  draco.setDecoderPath(
    import.meta.env && import.meta.env.DEV
      ? '/draco/'
      : new URL('../draco/', import.meta.url).href
  );
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  loader.load(
    new URL('../../public/models/RobotExpressive.glb', import.meta.url).href,
    (gltf) => {
      const model = gltf.scene;
      model.scale.setScalar(1.35);
      model.position.copy(home);
      scene.add(model);
      mixer = new THREE.AnimationMixer(model);
      const idle = gltf.animations.find((c) => c.name === 'Idle') || gltf.animations[0];
      if (idle && !REDUCED) mixer.clipAction(idle).play();
      modelRef = model;
    },
    undefined,
    () => { /* модель не загрузилась — сцена остаётся с зоной и сеткой */ }
  );
  let modelRef = null;

  /* ---------- размер/видимость ---------- */
  function resize() {
    const r = canvas.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / Math.max(1, r.height);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);
  let visible = true;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { threshold: 0.05 }).observe(section);

  /* ---------- цикл ---------- */
  const clock = new THREE.Clock();
  const K = 0.9, B = 0.75, REP = 26;
  function tick() {
    requestAnimationFrame(tick);
    if (!visible || document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05);

    // зона безопасности следует за курсором
    zone.visible = hasCursor;
    zone.position.copy(cursorPt);
    zone.material.opacity = 0.12 + Math.sin(clock.elapsedTime * 2.4) * 0.04;

    // силы: пружина к дому + отталкивание от курсора
    const force = new THREE.Vector3();
    force.addScaledVector(home.clone().sub(pos), K);
    force.addScaledVector(vel, -B);
    if (hasCursor) {
      const dvec = pos.clone().sub(cursorPt);
      const d = dvec.length();
      const R = 1.6;
      if (d < R) {
        const closeness = 1 - d / R;
        F = closeness * REP;
        force.addScaledVector(dvec.normalize(), F);
      } else F = 0;
    } else F = 0;

    vel.addScaledVector(force, dt);
    pos.addScaledVector(vel, dt);
    // границы сцены
    pos.x = THREE.MathUtils.clamp(pos.x, -2.6, 2.6);
    pos.z = THREE.MathUtils.clamp(pos.z, -1.4, 1.8);
    pos.y = THREE.MathUtils.clamp(pos.y, 0, 1.2);

    if (modelRef) {
      modelRef.position.lerp(new THREE.Vector3(pos.x, Math.max(0, pos.y), pos.z), 0.18);
      // наклон в сторону движения
      modelRef.rotation.z = THREE.MathUtils.clamp(-vel.x * 0.04, -0.3, 0.3);
    }

    if (mixer) mixer.update(dt);

    if (Math.random() < 0.08 && read) read.textContent = 'СИЛА: ' + F.toFixed(0) + ' Н';

    renderer.render(scene, camera);
  }
  if (REDUCED) {
    renderer.render(scene, camera);
  } else {
    tick();
  }
}
