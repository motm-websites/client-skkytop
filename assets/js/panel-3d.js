/* 3D rotating module viewer for the product hero (products/*.html).
   Markup comes from scripts/build.js:
     <div data-panel3d="L,W,T" data-image="/assets/Panel.webp"><img class="p3d-poster">…</div>
   L × W × T in mm come from data/products.json "dimensions"; the texture from its "image".
   Three.js (assets/js/vendor) is imported only once the hero is on screen. Without WebGL, or with
   prefers-reduced-motion, nothing loads and the static poster image stays. */
const box = document.querySelector('[data-panel3d]');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

if (box && !reduceMotion && hasWebGL()) {
  const io = new IntersectionObserver((entries) => {
    if (!entries[0].isIntersecting) return;
    io.disconnect();
    start().catch(() => {}); // any failure: the poster image simply stays
  });
  io.observe(box);
}

// Small gradient "studio" used as the environment map, so the aluminium edges read as brushed silver.
function studioTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 32);
  grd.addColorStop(0, '#ffffff');
  grd.addColorStop(0.45, '#dfe5ee');
  grd.addColorStop(0.55, '#8a93a3');
  grd.addColorStop(1, '#2b3140');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 32);
  g.fillStyle = 'rgba(255, 190, 120, .35)'; // warm patch on the key-light side
  g.fillRect(4, 4, 18, 10);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Soft contact shadow: radial gradient on a plane under the panel.
function shadowTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0, 0, 0, .55)');
  grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

async function start() {
  const [THREE, { OrbitControls }] = await Promise.all([
    import('./vendor/three.module.min.js'),
    import('./vendor/OrbitControls.js'),
  ]);
  const [length, width, thickness] = box.dataset.panel3d.split(',').map((mm) => mm / 1000); // mm -> m
  const poster = box.querySelector('.p3d-poster');

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0); // transparent: the hero's gradient circle shows through
  const canvas = renderer.domElement;
  canvas.className = 'p3d-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${poster.alt}, 3D view`);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = studioTexture(THREE);
  scene.environment = pmrem.fromEquirectangular(studio).texture;
  studio.dispose();
  pmrem.dispose();

  // ----- textures: front as-is, back mirrored horizontally -----
  const front = await new THREE.TextureLoader().loadAsync(box.dataset.image);
  front.colorSpace = THREE.SRGBColorSpace;
  front.anisotropy = renderer.capabilities.getMaxAnisotropy(); // cells stay sharp at an angle
  const back = front.clone();
  back.wrapS = THREE.RepeatWrapping;
  back.repeat.x = -1;
  back.needsUpdate = true;

  // ----- materials -----
  // the image already has its frame and a glare streak: subtle glass only, no raised frame on the front
  const glass = { roughness: 0.25, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 0.25 };
  const frontMat = new THREE.MeshPhysicalMaterial({ map: front, ...glass });
  const backMat = new THREE.MeshPhysicalMaterial({ map: back, color: 0xb3b3b3, ...glass }); // ~70% brightness: bifacial rear glass
  const aluminium = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.9, roughness: 0.35 });

  // ----- panel: BoxGeometry face order is +x, -x, +y, -y, +z (front), -z (back) -----
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(width, length, thickness),
    [aluminium, aluminium, aluminium, aluminium, frontMat, backMat],
  );
  // 3-part split junction box on the rear, near the top edge
  const jbMat = new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.6, metalness: 0.1 });
  const jbGeo = new THREE.BoxGeometry(0.085, 0.11, 0.02);
  for (const x of [-0.3, 0, 0.3]) {
    const jb = new THREE.Mesh(jbGeo, jbMat);
    jb.position.set(x * width, length / 2 - 0.14, -thickness / 2 - 0.01);
    panel.add(jb);
  }
  scene.add(panel);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.55),
    new THREE.MeshBasicMaterial({ map: shadowTexture(THREE), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -length / 2 - 0.1;
  scene.add(shadow);

  // ----- lights: soft ambient, warm key from top-left, cool blue rim from behind -----
  scene.add(new THREE.AmbientLight(0xffffff, 1.2));
  const key = new THREE.DirectionalLight(0xffd8b0, 1.6);
  key.position.set(-3, 4, 3);
  const rim = new THREE.DirectionalLight(0x3dd3f5, 3);
  rim.position.set(2.5, 1.5, -4);
  scene.add(key, rim);

  // ----- camera + controls -----
  // Same scale on every product page, framed for the longest module (2.463 m),
  // so the ACE 580–600 visibly reads longer than the others.
  const FOV = 30;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50);
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const fitDistance = (aspect) => Math.max(1.42 / tanHalf, 0.72 / (tanHalf * aspect));
  // initial pose: tilted ~8° and turned ~25° so it reads as 3D straight away
  camera.position.setFromSphericalCoords(fitDistance(1), THREE.MathUtils.degToRad(82), THREE.MathUtils.degToRad(25));

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableZoom: false,
    enablePan: false,
    enableDamping: true,
    dampingFactor: 0.08,
    autoRotate: true,
    autoRotateSpeed: 5, // with update(delta): 2π/60·5 rad/s = one turn in 12 s
    minPolarAngle: Math.PI / 3, // 60°
    maxPolarAngle: (2 * Math.PI) / 3, // 120°
  });
  canvas.style.touchAction = 'pan-y'; // OrbitControls sets "none"; vertical swipes must still scroll the page

  let resumeTimer;
  controls.addEventListener('start', () => {
    controls.autoRotate = false;
    clearTimeout(resumeTimer);
    box.classList.add('is-touched'); // fades the "Drag to rotate" hint out
  });
  controls.addEventListener('end', () => {
    resumeTimer = setTimeout(() => { controls.autoRotate = true; }, 3000);
  });

  // ----- sizing: drawing buffer follows the box at device pixel ratio (capped at 2) -----
  const resize = () => {
    const w = box.clientWidth;
    const h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.position.setLength(fitDistance(camera.aspect));
  };
  resize();
  new ResizeObserver(resize).observe(box);

  // ----- render loop: only while on screen and the tab is visible -----
  const clock = new THREE.Clock();
  let onScreen = true;
  const frame = () => {
    controls.update(Math.min(clock.getDelta(), 0.1)); // cap so a resumed loop doesn't jump
    renderer.render(scene, camera);
  };
  const run = () => {
    const active = onScreen && !document.hidden;
    if (active) clock.getDelta();
    renderer.setAnimationLoop(active ? frame : null);
  };
  new IntersectionObserver((entries) => { onScreen = entries[0].isIntersecting; run(); }).observe(box);
  document.addEventListener('visibilitychange', run);

  box.appendChild(canvas);
  frame();
  run();
  requestAnimationFrame(() => box.classList.add('is-3d')); // cross-fade poster -> canvas
}
