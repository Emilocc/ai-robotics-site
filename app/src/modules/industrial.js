// industrial.js — 3D-манипулятор с OrbitControls + слайдер «Эволюция обучения»
// (хаос → попытки → мастерство), IK-рука из примитивов
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { gsap, REDUCED, DPR } from '../main.js';

export function initIndustrial() {
  const canvas = document.getElementById('armCanvas');
  const section = document.getElementById('industrial');
  const slider = document.getElementById('trainSlider');
  const read = document.getElementById('armRead');
  if (!canvas || !section) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (e) { canvas.style.display = 'none'; return; }
  renderer.setPixelRatio(DPR);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070912, 0.06);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 60);
  camera.position.set(3.2, 1.8, 5.6);
  camera.lookAt(0, 0.6, 0);

  scene.add(new THREE.AmbientLight(0x404866, 1.0));
  const key = new THREE.DirectionalLight(0xbfd0ff, 0.9); key.position.set(-4, 6, 4); scene.add(key);
  const neon = new THREE.PointLight(0xff4d00, 2.2, 14, 2); neon.position.set(2.5, 2.2, 2.5); scene.add(neon);
  const cyan = new THREE.PointLight(0x00d9ff, 1.2, 14, 2); cyan.position.set(-3, -0.5, 2); scene.add(cyan);

  const grid = new THREE.GridHelper(16, 32, 0x232842, 0x141830);
  grid.position.y = -1.4; scene.add(grid);

  /* ---------- рука (примитивы + IK) ---------- */
  const L1 = 1.7, L2 = 1.35;
  const armRoot = new THREE.Group();
  scene.add(armRoot);

  const matBody = new THREE.MeshStandardMaterial({ color: 0x39415f, metalness: 0.85, roughness: 0.32 });
  const matJoint = new THREE.MeshStandardMaterial({ color: 0x232842, metalness: 0.7, roughness: 0.4, emissive: 0x1a1030, emissiveIntensity: 0.35 });
  const matNeon = new THREE.MeshStandardMaterial({ color: 0x0b0d18, emissive: 0xff4d00, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.2 });

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.66, 0.5, 28), matBody);
  pedestal.position.y = 0.25; armRoot.add(pedestal);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.72, 24), matJoint);
  column.position.y = 0.82; armRoot.add(column);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 12, 32), matNeon);
  collar.rotation.x = Math.PI / 2; collar.position.y = 1.16; armRoot.add(collar);

  const shoulderPivot = new THREE.Group(); shoulderPivot.position.y = 1.22; armRoot.add(shoulderPivot);
  shoulderPivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), matJoint));
  const upper = new THREE.Group(); shoulderPivot.add(upper);
  const upperMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, L1, 0.3), matBody);
  upperMesh.position.y = -L1 / 2; upper.add(upperMesh);
  const upperStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, L1 * 0.7, 0.02), matNeon);
  upperStripe.position.set(0.13, -L1 / 2, 0.16); upper.add(upperStripe);

  const elbowPivot = new THREE.Group(); elbowPivot.position.y = -L1; upper.add(elbowPivot);
  elbowPivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), matJoint));
  const fore = new THREE.Group(); elbowPivot.add(fore);
  const foreMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, L2, 0.22), matBody);
  foreMesh.position.y = -L2 / 2; fore.add(foreMesh);
  const foreStripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, L2 * 0.6, 0.02), matNeon);
  foreStripe.position.set(0.11, -L2 / 2, 0.12); fore.add(foreStripe);

  const wrist = new THREE.Group(); wrist.position.y = -L2; fore.add(wrist);
  wrist.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), matNeon));
  const fL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.09), matBody);
  fL.position.set(-0.09, -0.18, 0); wrist.add(fL);
  const fR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.09), matBody);
  fR.position.set(0.09, -0.18, 0); wrist.add(fR);

  // мишень-деталь
  const part = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.03, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0x0b0d18, emissive: 0x00d9ff, emissiveIntensity: 1.4 })
  );
  scene.add(part);

  // цель-ретикл
  const reticle = new THREE.Group();
  const retMat = new THREE.MeshBasicMaterial({ color: 0x00d9ff, transparent: true, opacity: 0.85 });
  reticle.add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 8, 40), retMat));
  scene.add(reticle);

  /* ---------- OrbitControls ---------- */
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.autoRotate = !REDUCED;
  controls.autoRotateSpeed = 0.7;
  controls.target.set(0, 0.7, 0);
  controls.minDistance = 3.5;
  controls.maxDistance = 12;
  controls.maxPolarAngle = Math.PI * 0.52;

  /* ---------- слайдер: хаос → попытки → мастерство ---------- */
  let chaos = 1, smooth = 0;
  function applyStage() {
    const v = slider ? +slider.value : 0; // 0..2
    chaos = Math.max(0, 1 - v);
    smooth = Math.min(1, v);
    if (read) {
      read.textContent = 'СТАДИЯ: ' + (v < 0.66 ? 'ХАОС' : v < 1.5 ? 'ПОПЫТКИ' : 'МАСТЕРСТВО');
    }
  }
  if (slider) {
    const upd = () => {
      const min = +slider.min || 0, max = +slider.max || 100;
      slider.style.setProperty('--fill', (((+slider.value - min) / (max - min)) * 100) + '%');
      applyStage();
    };
    slider.addEventListener('input', upd); upd();
  }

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

  /* ---------- логика обучения ---------- */
  const target = new THREE.Vector2(0.6, 1.2);
  const chaosGoal = new THREE.Vector2();
  const smoothGoal = new THREE.Vector2();
  let gripperOpen = 0.2;
  const clock = new THREE.Clock();
  let t = 0;

  function solveIK(tgt) {
    const sx = 0, sy = 1.22;
    const dx = tgt.x - sx, dy = tgt.y - sy;
    const d = Math.sqrt(dx * dx + dy * dy);
    const dMin = Math.abs(L1 - L2) + 0.06, dMax = L1 + L2 - 0.05;
    const dd = THREE.MathUtils.clamp(d, dMin, dMax);
    const ux = dx / (d || 1), uy = dy / (d || 1);

    const a1 = Math.acos(THREE.MathUtils.clamp((dd * dd + L1 * L1 - L2 * L2) / (2 * dd * L1), -1, 1));
    const baseA = Math.atan2(uy, ux);
    shoulderPivot.rotation.z = baseA + a1 + Math.PI / 2;
    const gamma = Math.acos(THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - dd * dd) / (2 * L1 * L2), -1, 1));
    elbowPivot.rotation.z = Math.PI - gamma;
    wrist.rotation.z = (baseA + Math.PI / 2) - (shoulderPivot.rotation.z + elbowPivot.rotation.z);

    const near = THREE.MathUtils.clamp(1 - Math.abs(d - dd) * 2.2, 0, 1);
    gripperOpen += ((0.12 + 0.2 * near) - gripperOpen) * 0.1;
    fL.position.x = -gripperOpen;
    fR.position.x = gripperOpen;

    reticle.position.set(tgt.x, tgt.y, 0.02);
    retMat.color.setHex(d > dMax ? 0xff4d00 : 0x00d9ff);
  }

  function tick() {
    requestAnimationFrame(tick);
    if (!visible || document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;

    // хаотичная цель
    const cFreq = 0.4 + chaos * 2.2;
    chaosGoal.set(Math.sin(t * cFreq) * 1.9, 0.5 + Math.sin(t * cFreq * 1.31 + 1.7) * 1.1);
    // плавная цель
    smoothGoal.set(Math.sin(t * 0.7) * 1.5, 0.8 + Math.sin(t * 0.5 + 1.2) * 0.7);
    // смесь по стадии
    target.x = THREE.MathUtils.lerp(chaosGoal.x, smoothGoal.x, smooth);
    target.y = THREE.MathUtils.lerp(chaosGoal.y, smoothGoal.y, smooth);

    solveIK(target);
    part.position.set(target.x, target.y - 0.05, 0.02);
    part.rotation.z = t * 0.8;
    part.rotation.x = Math.PI / 2 + Math.sin(t * 0.6) * 0.3;

    controls.update();
    renderer.render(scene, camera);
  }
  if (REDUCED) { applyStage(); solveIK(target); renderer.render(scene, camera); }
  else tick();
}
