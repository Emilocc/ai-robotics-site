/* ============================================================
   hero.js — WebGL hero: robot arm (2-bone IK) + particle field
   - mouse drives target point, light and camera parallax
   - scroll drives camera pull + arm rotation (ScrollTrigger)
   - gracefully degrades if WebGL/THREE is unavailable
   ============================================================ */
(function () {
  'use strict';

  var canvas = document.getElementById('heroCanvas');
  var hero = document.getElementById('hero');
  if (!canvas || !hero) return;

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Renderer guard ----------
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    canvas.style.display = 'none';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  var scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05060e, 0.075);

  var camera = new THREE.PerspectiveCamera(46, 1, 0.1, 60);
  camera.position.set(0, 0.6, 7.4);

  // ---------- Lights ----------
  scene.add(new THREE.AmbientLight(0x334, 0.9));
  var keyLight = new THREE.DirectionalLight(0x8b9dff, 0.55);
  keyLight.position.set(-4, 6, 4);
  scene.add(keyLight);

  var mouseLight = new THREE.PointLight(0xff6a00, 2.6, 14, 2);
  mouseLight.position.set(0, 1, 3.2);
  scene.add(mouseLight);

  var rimLight = new THREE.PointLight(0x37e6d4, 1.4, 16, 2);
  rimLight.position.set(3.6, -1.2, 2.4);
  scene.add(rimLight);

  // ---------- Ground grid ----------
  var grid = new THREE.Group();
  var gridHelper = new THREE.GridHelper(24, 48, 0x2a3054, 0x161a30);
  gridHelper.position.y = -2.2;
  grid.add(gridHelper);
  scene.add(grid);

  // ---------- Robot arm (built from primitives) ----------
  var L1 = 1.7, L2 = 1.35;               // link lengths
  var armRoot = new THREE.Group();        // base at origin-ish
  armRoot.position.set(1.55, -1.05, 0);
  scene.add(armRoot);

  function metal(color, emissive, ei) {
    return new THREE.MeshStandardMaterial({
      color: color, metalness: 0.85, roughness: 0.32,
      emissive: emissive || 0x000000, emissiveIntensity: ei || 0
    });
  }
  var matBody  = metal(0x39415f);
  var matJoint = metal(0x232842, 0x1a1030, 0.35);
  var matNeon  = new THREE.MeshStandardMaterial({ color: 0x0b0d18, emissive: 0xff6a00, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.2 });

  // base pedestal
  var base = new THREE.Group();
  var pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.66, 0.5, 28), matBody);
  pedestal.position.y = 0.25;
  base.add(pedestal);
  var column = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.72, 24), matJoint);
  column.position.y = 0.82;
  base.add(column);
  var collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 12, 32), matNeon);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.16;
  base.add(collar);
  armRoot.add(base);

  // shoulder pivot (origin of upper arm)
  var shoulderPivot = new THREE.Group();
  shoulderPivot.position.y = 1.22;
  armRoot.add(shoulderPivot);
  var shoulderHub = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), matJoint);
  shoulderPivot.add(shoulderHub);

  // upper arm
  var upper = new THREE.Group();
  shoulderPivot.add(upper);
  var upperMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, L1, 0.3), matBody);
  upperMesh.position.y = -L1 / 2;
  upper.add(upperMesh);
  var upperStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, L1 * 0.7, 0.02), matNeon);
  upperStripe.position.set(0.13, -L1 / 2, 0.16);
  upper.add(upperStripe);

  // elbow
  var elbowPivot = new THREE.Group();
  elbowPivot.position.y = -L1;
  upper.add(elbowPivot);
  var elbowHub = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), matJoint);
  elbowPivot.add(elbowHub);

  // forearm
  var fore = new THREE.Group();
  elbowPivot.add(fore);
  var foreMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, L2, 0.22), matBody);
  foreMesh.position.y = -L2 / 2;
  fore.add(foreMesh);
  var foreStripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, L2 * 0.6, 0.02), matNeon);
  foreStripe.position.set(0.11, -L2 / 2, 0.12);
  fore.add(foreStripe);

  // wrist + gripper
  var wrist = new THREE.Group();
  wrist.position.y = -L2;
  fore.add(wrist);
  var wristHub = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), matNeon);
  wrist.add(wristHub);
  var fingerL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.09), matBody);
  fingerL.position.set(-0.09, -0.18, 0);
  wrist.add(fingerL);
  var fingerR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.09), matBody);
  fingerR.position.set(0.09, -0.18, 0);
  wrist.add(fingerR);

  // ---------- IK target reticle (where mouse points) ----------
  var reticle = new THREE.Group();
  var ringGeo = new THREE.TorusGeometry(0.16, 0.014, 10, 40);
  var retMat = new THREE.MeshBasicMaterial({ color: 0x37e6d4, transparent: true, opacity: 0.85 });
  var retA = new THREE.Mesh(ringGeo, retMat);
  reticle.add(retA);
  var retB = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.006, 8, 40), new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.5 }));
  reticle.add(retB);
  scene.add(reticle);

  // ---------- Particle field ----------
  var P_COUNT = 1500;
  var pGeo = new THREE.BufferGeometry();
  var pPos = new Float32Array(P_COUNT * 3);
  var pSeed = new Float32Array(P_COUNT);
  for (var i = 0; i < P_COUNT; i++) {
    pPos[i * 3 + 0] = (Math.random() - 0.5) * 18;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 10;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
    pSeed[i] = Math.random() * Math.PI * 2;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  var pMat = new THREE.PointsMaterial({
    color: 0x9ba3c7, size: 0.03, transparent: true, opacity: 0.65,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  });
  var particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

  // ---------- Mouse state ----------
  var mouse = { x: 0, y: 0, tx: 0, ty: 0 };          // normalized -1..1
  var target = new THREE.Vector2(-1.2, 1.15);         // world target for IK
  var targetGoal = new THREE.Vector2(-1.2, 1.15);
  var fine = { x: 0, y: 0 };                          // fine pointer offset (no hover)
  var hasPointer = window.matchMedia && window.matchMedia('(pointer:fine)').matches;

  window.addEventListener('pointermove', function (e) {
    if (!hasPointer) return;
    mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.ty = -((e.clientY / window.innerHeight) * 2 - 1);
    targetGoal.x = mouse.tx * 2.6 + 0.35;
    targetGoal.y = THREE.MathUtils.clamp(mouse.ty * 1.9 + 0.35, -0.6, 1.9);
  }, { passive: true });

  // ---------- Sizing ----------
  function resize() {
    var w = hero.clientWidth, h = hero.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  // ---------- Two-bone IK in the arm plane ----------
  var gripperOpen = 1;
  function solveIK(t) {
    // shoulder world origin
    var sx = armRoot.position.x, sy = armRoot.position.y + 1.22;
    var dx = t.x - sx, dy = t.y - sy;
    var d = Math.sqrt(dx * dx + dy * dy);
    var dMin = Math.abs(L1 - L2) + 0.06, dMax = L1 + L2 - 0.05;
    var dd = THREE.MathUtils.clamp(d, dMin, dMax);
    var ux = dx / (d || 1), uy = dy / (d || 1);
    // effector point on the reachable arc
    var ex = sx + ux * dd, ey = sy + uy * dd;

    var a1 = Math.acos(THREE.MathUtils.clamp((dd * dd + L1 * L1 - L2 * L2) / (2 * dd * L1), -1, 1));
    var baseA = Math.atan2(uy, ux);
    var shoulderAngle = baseA + a1;      // arm hangs down: links point -Y in local space
    var elbowTurn = Math.PI - (Math.acos(THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - dd * dd) / (2 * L1 * L2), -1, 1)) - 0) ;
    // local rotation convention: links built along -Y, so rotate by (shoulderAngle + PI/2)
    shoulderPivot.rotation.z = shoulderAngle + Math.PI / 2;
    elbowPivot.rotation.z = elbowTurn;

    // wrist: align gripper toward target
    wrist.rotation.z = (baseA + Math.PI / 2) - (shoulderPivot.rotation.z + elbowPivot.rotation.z);

    // gripper open/close by proximity
    var near = THREE.MathUtils.clamp(1 - Math.abs(d - dd) * 2.2, 0, 1);
    gripperOpen += ((0.12 + 0.2 * near) - gripperOpen) * 0.1;
    fingerL.position.x = -gripperOpen;
    fingerR.position.x = gripperOpen;

    // reticle at requested target (may be outside reach)
    reticle.position.set(t.x, t.y, 0.02);
    var reach = d > dMax ? 0xff3d8a : 0x37e6d4;
    retMat.color.setHex(reach);
  }

  // ---------- Idle motion (when no pointer) ----------
  var idleT = 0;

  // ---------- Scroll progress ----------
  var scrollP = 0;
  if (window.gsap && window.ScrollTrigger) {
    window.gsap.to({ p: 0 }, {
      p: 1, ease: 'none',
      scrollTrigger: {
        trigger: hero, start: 'top top', end: 'bottom top', scrub: true,
        onUpdate: function (self) { scrollP = self.progress; }
      }
    });
  }

  // ---------- Visibility ----------
  var visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (ents) {
      visible = ents[0].isIntersecting;
    }, { threshold: 0.02 }).observe(hero);
  }

  // ---------- Loop ----------
  var clock = new THREE.Clock();
  function tick() {
    requestAnimationFrame(tick);
    if (!visible || document.hidden) return;
    var dt = Math.min(clock.getDelta(), 0.05);
    var t = clock.elapsedTime;

    // smooth mouse + target
    mouse.x += (mouse.tx - mouse.x) * 0.06;
    mouse.y += (mouse.ty - mouse.y) * 0.06;
    target.x += (targetGoal.x - target.x) * 0.08;
    target.y += (targetGoal.y - target.y) * 0.08;

    // idle wander when pointer never moved
    if (!hasPointer || (mouse.tx === 0 && mouse.ty === 0)) {
      idleT += dt * 0.5;
      targetGoal.x = Math.sin(idleT) * 1.9 + 0.35;
      targetGoal.y = 0.9 + Math.sin(idleT * 0.7 + 1.3) * 0.9;
    }

    solveIK(target);

    // mouse light follows cursor
    mouseLight.position.set(mouse.x * 5.5, mouse.y * 3 + 0.8, 3.1);

    // particles drift
    var arr = pGeo.attributes.position.array;
    for (var i = 0; i < P_COUNT; i++) {
      var s = pSeed[i];
      arr[i * 3 + 0] += Math.sin(t * 0.35 + s) * 0.0016;
      arr[i * 3 + 1] += Math.cos(t * 0.28 + s * 1.7) * 0.0016 + 0.0012;
      if (arr[i * 3 + 1] > 5.2) arr[i * 3 + 1] = -5.2;
    }
    pGeo.attributes.position.needsUpdate = true;
    particles.rotation.y = t * 0.02 + scrollP * 0.6;

    // camera parallax + scroll pull
    camera.position.x += (mouse.x * 0.55 - camera.position.x) * 0.05;
    camera.position.y += (0.6 + mouse.y * 0.3 + scrollP * 1.35 - camera.position.y) * 0.05;
    camera.position.z += (7.4 + scrollP * 2.2 - camera.position.z) * 0.05;
    camera.lookAt(0, 0.2 + scrollP * 0.6, 0);

    // arm slow spin on scroll
    armRoot.rotation.y = Math.sin(t * 0.22) * 0.12 + scrollP * 0.9;

    // reticle pulse
    var pulse = 1 + Math.sin(t * 3.2) * 0.08;
    reticle.scale.set(pulse, pulse, pulse);

    renderer.render(scene, camera);
  }
  if (reduced) {
    solveIK(target); renderer.render(scene, camera);
  } else {
    tick();
  }
})();
