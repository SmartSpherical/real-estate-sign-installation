/* 3D real-estate post sign.
   Hero: a pinned, scroll-scrubbed film. A modern estate at blue hour; the crew's work is
   played out on the front lawn: laser survey → ground broken and post driven 24" →
   laser plumb → arm, hardware and panel hung → uplights, house lights, SOLD.
   Every effect is a pure function of scroll progress, so it scrubs both ways.
   Process section: the booking lifecycle on a simpler lawn (pin → locates → install →
   open house → SOLD). */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const S = window.SITE;
const SC = () => window.SCROLL || { hero: 0, stats: 0, process: 0, anyVisible: true };
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isMobile = matchMedia("(max-width: 860px)").matches;
const canvas = document.getElementById("scene");

const GOLD = 0xd9b97c, NAVY = "#0d1628", GOLD_CSS = "#d9b97c", IVORY = "#f4efe4";
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const range = (a, b, v) => clamp((v - a) / (b - a));
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeIn = (t) => Math.pow(clamp(t), 2.4);
const easeInOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const bounce = (t) => { t = clamp(t); const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; };
const damped = (t, f = 16, k = 5) => (t <= 0 ? 0 : Math.exp(-k * t) * Math.sin(f * t));
const ready = () => window.dispatchEvent(new Event("scene-ready"));
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function fail(err) {
  console.warn("3D scene disabled:", err);
  document.documentElement.classList.add("no-webgl");
  canvas.style.display = "none";
  ready();
}

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); } catch (e) { fail(e); }
if (renderer) init().catch(fail);

async function init() {
  if (window.SCENE_ABANDONED) return fail("loaded too late");
  try {
    await Promise.race([
      Promise.all([document.fonts.load('800 100px "Inter Tight"'), document.fonts.load('500 100px "Cormorant Garamond"'), document.fonts.load('italic 500 100px "Cormorant Garamond"')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {}
  if (window.SCENE_ABANDONED) return fail("loaded too late");
  renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.25 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const SHADOWS = !isMobile;
  renderer.shadowMap.enabled = SHADOWS;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const BG_PROC = new THREE.Color(0x0a0f18), BG_HERO = new THREE.Color(0x08090b);
  const FOG_HERO = new THREE.Color(0x0c111c);
  scene.fog = new THREE.Fog(0x0a0f18, 16, 40);

  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 160);

  // studio reflections for lacquer, brass and gold foil
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  /* ---------- lights ---------- */
  const hemi = new THREE.HemisphereLight(0x8fa8d8, 0x1d2a18, 0.55); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffe8cc, 2.0);
  key.position.set(-5, 8, 7);
  if (SHADOWS) {
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; key.shadow.radius = 5;
  }
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x6aa2ff, 1.4); rim.position.set(6, 3, -6); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffe2bd, 0); fill.position.set(6, 4, 9); scene.add(fill);
  const spot = new THREE.SpotLight(0xffd29a, 0, 9, 0.5, 0.6, 1.2); scene.add(spot, spot.target);
  if (SHADOWS) { spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0008; }
  const houseGlow = new THREE.PointLight(0xffb36b, 0, 26, 1.6); scene.add(houseGlow);
  const poolGlow = new THREE.PointLight(0x3fd6e6, 0, 12, 1.8); scene.add(poolGlow);
  const lampLight = new THREE.PointLight(0xffc98a, 0, 16, 1.5); scene.add(lampLight);

  /* ---------- materials ---------- */
  const white = new THREE.MeshPhysicalMaterial({ color: 0xe6dfd1, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.14, envMap: envTex, envMapIntensity: 0.5 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xd8b679, roughness: 0.24, metalness: 1, envMap: envTex, envMapIntensity: 1.1 });

  /* ---------- the sign ---------- */
  const rig = new THREE.Group(); scene.add(rig);
  const pivot = new THREE.Group(); rig.add(pivot);
  const CX = 0.97, CY = 1.72;                      // visual centre of the sign
  pivot.position.set(-CX, -CY, 0);
  const shadowed = (m) => { if (SHADOWS) { m.castShadow = true; m.receiveShadow = true; } return m; };

  const parts = {};
  const part = (name, obj, home) => { obj.position.copy(home); pivot.add(obj); parts[name] = { obj, home: home.clone(), homeRot: obj.rotation.clone() }; return obj; };

  part("post", shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.13, 4.0, 0.13), white)), new THREE.Vector3(0, 1.4, 0));
  const capGeo = new THREE.ConeGeometry(0.11, 0.16, 4); capGeo.rotateY(Math.PI / 4);
  part("cap", shadowed(new THREE.Mesh(capGeo, metal)), new THREE.Vector3(0, 3.48, 0));
  part("arm", shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.1, 0.1), white)), new THREE.Vector3(1.03, 3.05, 0));
  const brace = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.06), white));
  brace.rotation.z = Math.atan2(0.42, 0.5); part("brace", brace, new THREE.Vector3(0.31, 2.8, 0));
  // brass collar + bolts where the arm meets the post
  const collar = new THREE.Group();
  const collarBand = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.2, 0.17), metal); collar.add(collarBand);
  const bolts = [-0.05, 0.05].map((y) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8), metal); b.rotation.x = Math.PI / 2; b.position.set(0, y, 0.1); collar.add(b); return b; });
  part("collar", collar, new THREE.Vector3(0, 3.05, 0));

  // hanging panel (pivots on the arm so it can swing)
  const panelSet = panelTextures(S.hero.panelText || "FOR SALE");
  const panelFace = new THREE.MeshStandardMaterial({ map: panelSet.color, metalnessMap: panelSet.orm, roughnessMap: panelSet.orm, metalness: 1, roughness: 1, envMap: envTex, envMapIntensity: 1.25 });
  const panelBack = new THREE.MeshStandardMaterial({ color: 0x0d1628, roughness: 0.55, envMap: envTex, envMapIntensity: 0.3 });
  const panelMats = [metal, metal, metal, metal, panelFace, panelBack];
  const swing = new THREE.Group();
  const hookGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6);
  [-0.6, 0.6].forEach((x) => { const h = new THREE.Mesh(hookGeo, metal); h.position.set(x, -0.11, 0); swing.add(h); });
  const panel = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.035), panelMats));
  panel.position.y = -0.72; swing.add(panel);
  // gold-foil glint: a light band masked by the foil artwork, swept across on reveal
  const sheenMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uMask: { value: panelSet.mask }, uSweep: { value: -1 }, uOp: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `uniform sampler2D uMask; uniform float uSweep, uOp; varying vec2 vUv;
      void main(){ float m = texture2D(uMask, vUv).r; float x = vUv.x + vUv.y * .35;
        float b = exp(-pow((x - uSweep) * 6.5, 2.)) + .35 * exp(-pow((x - uSweep + .22) * 14., 2.));
        gl_FragColor = vec4(vec3(1., .84, .58) * m * b * uOp * 2.2, 1.); }`,
  });
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), sheenMat);
  sheen.position.set(0, -0.72, 0.0185); swing.add(sheen);
  // SOLD slash sticker (process section)
  const slash = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.3), new THREE.MeshStandardMaterial({ map: slashTexture(), transparent: true, roughness: 0.5 }));
  slash.position.set(0, -0.72, 0.022); slash.rotation.z = 0.33; slash.scale.setScalar(0.0001); swing.add(slash);
  part("panel", swing, new THREE.Vector3(1.15, 3.0, 0));

  // riders hang below the panel
  const makeRider = (tex) => {
    const g = new THREE.Group();
    [-0.5, 0.5].forEach((x) => { const h = new THREE.Mesh(hookGeo, metal); h.scale.y = 0.4; h.position.set(x, -0.05, 0); g.add(h); });
    const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 0.03), [metal, metal, metal, metal, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.2, envMap: envTex, envMapIntensity: 0.6 }), panelBack]));
    m.position.y = -0.25; g.add(m); return g;
  };
  const riderSold = makeRider(riderTexture("SOLD", GOLD_CSS, NAVY));
  const riderOpen = makeRider(riderTexture("OPEN HOUSE", NAVY, GOLD_CSS));
  riderSold.position.set(0, -1.22, 0); riderOpen.position.set(0, -1.22, 0);
  swing.add(riderSold, riderOpen);

  // brochure box on the post
  const brochure = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.12), new THREE.MeshPhysicalMaterial({ color: 0xe9e7e1, roughness: 0.08, transmission: 0, transparent: true, opacity: 0.85, clearcoat: 1, envMap: envTex, envMapIntensity: 0.8 })));
  part("brochure", brochure, new THREE.Vector3(-0.14, 1.2, 0.06));

  function resetParts() {
    for (const p of Object.values(parts)) {
      p.obj.position.copy(p.home); p.obj.rotation.copy(p.homeRot); p.obj.scale.setScalar(1); p.obj.visible = true;
    }
  }

  /* ======================================================================
     HERO: the estate at blue hour
     ====================================================================== */
  const estate = new THREE.Group(); scene.add(estate);
  const R = rng(7);

  // sky dome + stars follow the camera so the horizon is infinitely far away
  const skyGroup = new THREE.Group(); scene.add(skyGroup);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTop: { value: new THREE.Color(0x03050b) }, uMid: { value: new THREE.Color(0x0b1428) }, uHor: { value: new THREE.Color(0x1b2233) }, uWarm: { value: new THREE.Color(0x6a3c22) }, uGlow: { value: 1 } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `uniform vec3 uTop, uMid, uHor, uWarm; uniform float uGlow; varying vec3 vP;
      void main(){ float h = vP.y;
        vec3 c = mix(uHor, uMid, smoothstep(-.02, .22, h)); c = mix(c, uTop, smoothstep(.22, .75, h));
        float d = max(0., dot(normalize(vec3(vP.x, 0., vP.z)), normalize(vec3(-.35, 0., -1.))));
        c += uWarm * pow(d, 5.) * (1. - smoothstep(-.02, .2, h)) * uGlow;
        gl_FragColor = vec4(c, 1.); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 16), skyMat); sky.renderOrder = -10; skyGroup.add(sky);
  {
    const N = isMobile ? 500 : 1100, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const th = R() * Math.PI * 2, y = 0.08 + Math.pow(R(), 0.7) * 0.92, r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(th) * r * 110, y * 110, Math.sin(th) * r * 110], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    skyGroup.add(new THREE.Points(g, new THREE.PointsMaterial({ size: isMobile ? 1.4 : 1.6, sizeAttenuation: false, color: 0xc8d6ff, transparent: true, opacity: 0.75, fog: false, depthWrite: false })));
  }

  // ground: lawn, sidewalk, curb, wet road
  const grassT = grassTexture(); grassT.repeat.set(70, 70);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: grassT, color: 0x8fa682, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; if (SHADOWS) ground.receiveShadow = true; estate.add(ground);
  const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(200, 0.06, 1.5), new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.85 }));
  sidewalk.position.set(0, 0.03, 2.7); if (SHADOWS) sidewalk.receiveShadow = true; estate.add(sidewalk);
  const curb = new THREE.Mesh(new THREE.BoxGeometry(200, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: 0x6a6d72, roughness: 0.8 }));
  curb.position.set(0, 0.07, 3.56); estate.add(curb);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(200, 12), new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.32, metalness: 0.1, envMap: envTex, envMapIntensity: 0.08 }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.004, 9.67); if (SHADOWS) road.receiveShadow = true; estate.add(road);

  // the house: limestone, charred timber, floor-to-ceiling glass
  const stone = new THREE.MeshStandardMaterial({ color: 0x8f897d, roughness: 0.85 });
  const timber = new THREE.MeshStandardMaterial({ color: 0x17140f, roughness: 0.7 });
  const slab = new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.6 });
  const interiorT = interiorTexture();
  const house = new THREE.Group(); house.position.set(-4, 0, -23); estate.add(house);
  const box = (w, h, d, mat, x, y, z, parent = house) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); if (SHADOWS) m.receiveShadow = true; parent.add(m); return m; };
  box(24, 0.45, 10, stone, 0, 0.22, 0);                         // terrace plinth
  box(16, 4.2, 7, slab, -1, 2.55, -0.5);                         // ground floor volume
  box(17, 0.3, 7.6, stone, -0.5, 4.8, -0.2);                     // floor slab
  box(19, 3.6, 8, timber, 2.6, 6.75, 0);                         // cantilevered upper floor
  box(20, 0.26, 8.8, slab, 2.6, 8.68, 0);                        // roof blade
  box(1, 4.4, 9.4, stone, -9.4, 2.6, 0.2);                       // limestone fin wall
  box(0.6, 8.2, 0.6, slab, 9.2, 4.55, 3.4);                      // steel column
  const windows = [];
  const addWin = (w, h, x, y, z, base, uvx) => {
    const t = interiorT.clone(); t.needsUpdate = true; t.repeat.set(w / 14, 1); t.offset.x = uvx;
    const m = new THREE.MeshStandardMaterial({ color: 0x07080b, roughness: 0.08, metalness: 0.6, envMap: envTex, envMapIntensity: 0.35, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: base });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.position.set(x, y, z); house.add(mesh);
    windows.push({ m, base }); return mesh;
  };
  for (let i = 0; i < 6; i++) addWin(2.35, 3.8, -7.1 + i * 2.45, 2.45, 3.01, i === 2 || i === 3 ? 0.4 : 0.1, i * 0.17);
  for (let i = 0; i < 5; i++) { const mul = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.9, 0.08), slab); mul.position.set(-5.88 + i * 2.45, 2.45, 3.04); house.add(mul); }
  for (let i = 0; i < 4; i++) addWin(3.9, 1.7, -2.6 + i * 4.05, 6.6, 4.01, i === 1 ? 0.35 : 0.05, 0.1 + i * 0.23);
  // facade wash lights on the stone fin
  const washT = washTexture();
  const washMat = new THREE.MeshBasicMaterial({ map: washT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 4.4), washMat); wash.position.set(-9.4, 2.6, 4.92); house.add(wash);

  // infinity pool
  const noiseT = noiseTexture();
  const water = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.6), new THREE.MeshStandardMaterial({ color: 0x041a20, roughness: 0.06, metalness: 0.2, envMap: envTex, envMapIntensity: 0.5, emissive: 0x2bbcd0, emissiveMap: noiseT, emissiveIntensity: 0.1 }));
  water.rotation.x = -Math.PI / 2; water.position.set(-5, 0.47, -15.6); estate.add(water);
  [[0, -1.45, 10.6, 0.3], [0, 1.45, 10.6, 0.3], [-5.15, 0, 0.3, 2.6], [5.15, 0, 0.3, 2.6]].forEach(([x, z, w, d]) => box(w, 0.08, d, stone, -5 + x, 0.49, -15.6 + z, estate));
  box(10.6, 0.5, 3.2, stone, -5, 0.22, -15.6, estate);

  // walkway pavers and path bollards
  for (let i = 0; i < 15; i++) box(1.5, 0.05, 0.8, stone, -4, 0.03, 1.4 - i * 1.0, estate).material = new THREE.MeshStandardMaterial({ color: 0x77726a, roughness: 0.9 });
  const bollards = [];
  const poolTex = radialTexture("255,205,140");
  [[-5.1, 1.1], [-2.9, -0.4], [-5.1, -1.9], [-2.9, -3.4], [-5.1, -4.9], [-2.9, -6.4], [-5.1, -7.9], [-2.9, -9.4], [-5.1, -10.9], [-2.9, -12.4]].forEach(([x, z], i) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); estate.add(g);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.55, 12), timber); b.position.y = 0.275; g.add(b);
    const capM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffc98a, emissiveIntensity: 0 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12), capM); cap.position.y = 0.5; g.add(cap);
    const pm = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), pm); pl.rotation.x = -Math.PI / 2; pl.position.y = 0.06; g.add(pl);
    bollards.push({ capM, pm, i });
  });

  // landscape: sculpted trees, hedges, distant tree line
  const leaf = new THREE.MeshStandardMaterial({ color: 0x1a291e, roughness: 1, flatShading: true });
  const bark = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 1 });
  const tree = (x, z, h) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); estate.add(g);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, h * 0.5, 7), bark); tr.position.y = h * 0.25; g.add(tr);
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry(h * (0.28 - k * 0.04), 1), leaf);
      f.position.set((R() - .5) * h * .2, h * (0.55 + k * 0.17), (R() - .5) * h * .2); f.scale.y = 1.15;
      if (SHADOWS) f.castShadow = true; g.add(f);
    }
  };
  [[-16, -16, 7.5], [10, -20, 9], [13.5, -10, 6.5], [-12, -6, 5.5], [7.5, -8, 4.6], [19, -24, 10], [-21, -24, 9], [-24, -8, 7.5], [25, -12, 8.5], [-8.5, -2.5, 3.2]].forEach((a) => tree(...a));
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x18241a, roughness: 1 });
  box(9, 0.85, 0.8, hedgeMat, 6.5, 0.42, -11.5, estate); box(6, 0.85, 0.8, hedgeMat, -11, 0.42, -11.5, estate);
  {
    const N = 90, cone = new THREE.ConeGeometry(1, 1, 7), m = new THREE.MeshBasicMaterial({ color: 0x05080a });
    const inst = new THREE.InstancedMesh(cone, m, N), o = new THREE.Object3D();
    for (let i = 0; i < N; i++) {
      const a = -Math.PI * 0.95 + (i / N) * Math.PI * 1.9 + (R() - .5) * 0.05, r = 42 + R() * 16, h = 7 + R() * 9;
      o.position.set(Math.sin(a) * r, h / 2, -Math.cos(a) * r - 6); o.scale.set(h * 0.28, h, h * 0.28); o.updateMatrix(); inst.setMatrixAt(i, o.matrix);
    }
    estate.add(inst);
  }

  // street lamp with a soft volumetric cone
  const lamp = new THREE.Group(); lamp.position.set(10.5, 0, 4.0); estate.add(lamp);
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.4, 10), slab); lampPole.position.y = 2.2; lamp.add(lampPole);
  const lampHeadM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffd8a8, emissiveIntensity: 3 });
  const lampHead = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.12, 16), lampHeadM); lampHead.position.y = 4.42; lamp.add(lampHead);
  const coneM = new THREE.MeshBasicMaterial({ map: coneTexture(), transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const lampCone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.3, 32, 1, true), coneM); lampCone.position.y = 2.2; lamp.add(lampCone);
  const lampPoolM = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
  const lampPool = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), lampPoolM); lampPool.rotation.x = -Math.PI / 2; lampPool.position.y = 0.07; lamp.add(lampPool);

  /* ---------- the install crew's effects ---------- */
  const fx = new THREE.Group(); estate.add(fx);
  const add = (m) => { fx.add(m); return m; };
  const glow = (col, op = 0) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

  // 1 · survey: radar grid sweeping out from the mark, crosshair rings, sky beam
  const gridMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScan: { value: 0 }, uOp: { value: 0 }, uCol: { value: new THREE.Color(GOLD) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `uniform float uScan, uOp; uniform vec3 uCol; varying vec2 vUv;
      void main(){ vec2 p = (vUv - .5) * 16.; float r = length(p);
        vec2 q = p * 2.; vec2 gd = abs(fract(q - .5) - .5) / fwidth(q); float line = 1. - min(min(gd.x, gd.y), 1.);
        vec2 q2 = p * .5; vec2 gd2 = abs(fract(q2 - .5) - .5) / fwidth(q2); float major = 1. - min(min(gd2.x, gd2.y), 1.);
        float ring = uScan * 9.;
        float reveal = 1. - smoothstep(ring - .4, ring, r);
        float front = exp(-pow((r - ring) * 2.6, 2.)) * step(.01, uScan) * (1. - smoothstep(.85, 1., uScan));
        float fade = 1. - smoothstep(2.5, 7.5, r);
        float a = ((line * .22 + major * .45) * reveal + front * .9) * fade;
        gl_FragColor = vec4(uCol * a * uOp, 1.); }`,
  });
  const grid = add(new THREE.Mesh(new THREE.PlaneGeometry(16, 16), gridMat)); grid.rotation.x = -Math.PI / 2; grid.position.y = 0.015;
  const ringA = add(new THREE.Mesh(new THREE.RingGeometry(0.56, 0.585, 96, 1, 0, Math.PI * 1.6), glow(GOLD))); ringA.rotation.x = -Math.PI / 2; ringA.position.y = 0.02;
  const ringB = add(new THREE.Mesh(new THREE.RingGeometry(0.34, 0.35, 96, 1, 0, Math.PI * 1.2), glow(GOLD))); ringB.rotation.x = -Math.PI / 2; ringB.position.y = 0.02;
  const ticks = new THREE.Group(); ticks.position.y = 0.021; fx.add(ticks);
  for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.32), ringA.material); t.rotation.x = -Math.PI / 2; t.rotation.z = i * Math.PI / 2; t.position.set(Math.sin(i * Math.PI / 2) * 0.78, 0, Math.cos(i * Math.PI / 2) * 0.78); ticks.add(t); }
  const beamCore = add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 30, 6, 1, true), glow(0xffe2b0))); beamCore.position.y = 15;
  const beamHalo = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 30, 16, 1, true), glow(GOLD))); beamHalo.position.y = 15;
  const markerMat = glow(GOLD); const marker = add(new THREE.Mesh(new THREE.CircleGeometry(0.09, 32), markerMat)); marker.rotation.x = -Math.PI / 2; marker.position.y = 0.022;
  const halo = add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: radialTexture("235,200,140"), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }))); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.018;
  const beacon = add(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 96), glow(GOLD))); beacon.rotation.x = -Math.PI / 2; beacon.position.y = 0.02;

  // 2 · set: ground opens, soil thrown, post driven in, shockwave and dust
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x1f160f, roughness: 1, transparent: true, opacity: 0 });
  const soil = add(new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), soilMat)); soil.rotation.x = -Math.PI / 2; soil.position.y = 0.012;
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x050302, transparent: true, opacity: 0 });
  const hole = add(new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), holeMat)); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.016;
  const moundMat = new THREE.MeshStandardMaterial({ color: 0x2a1d13, roughness: 1, transparent: true, opacity: 0 });
  const mound = add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 40), moundMat)); mound.rotation.x = -Math.PI / 2; mound.scale.z = 0.5; mound.position.y = 0.01;
  const shock = [0, 1].map(() => { const m = add(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 96), glow(0xffd9a0))); m.rotation.x = -Math.PI / 2; m.position.y = 0.03; return m; });
  const softDot = radialTexture("255,255,255");
  const burst = (n, size, color, blending, seed, init) => {
    const r2 = rng(seed), geo = new THREE.BufferGeometry(), arr = new Float32Array(n * 3), seeds = [];
    for (let i = 0; i < n; i++) seeds.push(init(r2));
    geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, color, map: softDot, transparent: true, opacity: 0, depthWrite: false, blending }));
    pts.frustumCulled = false; fx.add(pts); return { pts, arr, seeds, geo };
  };
  const soilFx = burst(isMobile ? 90 : 180, 0.07, 0x5a3f2a, THREE.NormalBlending, 11, (r) => ({ a: r() * Math.PI * 2, sp: 0.6 + r() * 1.6, up: 1.6 + r() * 2.6, d: r() * 0.45 }));
  const dustFx = burst(isMobile ? 80 : 160, 0.5, 0xb9a58a, THREE.NormalBlending, 12, (r) => ({ a: r() * Math.PI * 2, sp: 0.4 + r(), up: r(), sw: (r() - .5) * 0.8 }));
  const sparkFx = burst(isMobile ? 90 : 180, 0.06, 0xffdca0, THREE.AdditiveBlending, 13, (r) => ({ a: r() * Math.PI * 2, rr: 0.4 + r() * 1.4, y: r() * 3.8, sp: 0.3 + r() * 0.7, tw: r() * 6 }));

  // 3 · plumb: tripod laser throwing a vertical line onto the post
  const laserRig = new THREE.Group(); laserRig.position.set(-2.7, 0, 0.7); fx.add(laserRig);
  const tripodM = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.5, metalness: 0.6, envMap: envTex, envMapIntensity: 0.5 });
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.25, 6), tripodM); const a = i * Math.PI * 2 / 3; l.position.set(Math.sin(a) * 0.2, 0.58, Math.cos(a) * 0.2); l.rotation.set(Math.cos(a) * 0.32, 0, -Math.sin(a) * 0.32); laserRig.add(l); }
  const laserHead = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), new THREE.MeshStandardMaterial({ color: 0xd9b97c, metalness: 1, roughness: 0.3, envMap: envTex })); laserHead.position.y = 1.22; laserRig.add(laserHead);
  const lensM = glow(0xffe2b0); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), lensM); lens.position.set(0.08, 1.22, 0.04); lens.rotation.y = Math.PI / 2; laserRig.add(lens);
  const fanMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uOp: { value: 0 }, uCol: { value: new THREE.Color(0xffd28a) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: "uniform float uOp; uniform vec3 uCol; varying vec2 vUv; void main(){ float a = pow(1. - vUv.x, 2.) * .5 + .04; gl_FragColor = vec4(uCol * a * uOp * .18, 1.); }",
  });
  const fanGeo = new THREE.BufferGeometry();
  fanGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
  fanGeo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, .5, 1, 0, 1, 1]), 2));
  const fan = add(new THREE.Mesh(fanGeo, fanMat)); fan.frustumCulled = false;
  const plumbLineMat = glow(0xffe2b0);
  const plumbLine = add(new THREE.Mesh(new THREE.PlaneGeometry(0.012, 3.6), plumbLineMat));

  /* ======================================================================
     PROCESS section: lawn, sidewalk, houses (unchanged story)
     ====================================================================== */
  const lot = new THREE.Group(); scene.add(lot);
  const lawnMat = new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1, transparent: true, opacity: 0, color: 0x9fb48f });
  lawnMat.map.repeat.set(18, 12);
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), lawnMat);
  lawn.rotation.x = -Math.PI / 2; if (SHADOWS) lawn.receiveShadow = true; lot.add(lawn);
  const walkMat = new THREE.MeshStandardMaterial({ color: 0x6b6d72, roughness: 0.9, transparent: true, opacity: 0 });
  const walk = new THREE.Mesh(new THREE.BoxGeometry(60, 0.06, 1.4), walkMat); walk.position.set(0, 0.03, 2.6); if (SHADOWS) walk.receiveShadow = true; lot.add(walk);
  const poolMat = new THREE.MeshBasicMaterial({ map: radialTexture("255,190,110"), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), poolMat); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.02; lot.add(pool);

  const houses = new THREE.Group(); lot.add(houses);
  const houseMats = [];
  const addHouse = (x, z, w, h, d, lit) => {
    const g = new THREE.Group();
    const bodyM = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: .9, transparent: true, opacity: 0 }); houseMats.push(bodyM);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyM); body.position.y = h / 2; g.add(body);
    const shape = new THREE.Shape(); shape.moveTo(-w / 2 - .2, 0); shape.lineTo(0, h * 0.55); shape.lineTo(w / 2 + .2, 0); shape.lineTo(-w / 2 - .2, 0);
    const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: d + 0.3, bevelEnabled: false }); roofGeo.translate(0, 0, -(d + 0.3) / 2);
    const roofM = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: .8, transparent: true, opacity: 0 }); houseMats.push(roofM);
    const roof = new THREE.Mesh(roofGeo, roofM); roof.position.y = h; g.add(roof);
    lit.forEach(([wx, wy, ww, wh]) => {
      const wm = new THREE.MeshBasicMaterial({ color: 0xb98345, transparent: true, opacity: 0 }); houseMats.push(wm); wm.userData.window = true;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), wm); win.position.set(wx, wy, d / 2 + 0.01); g.add(win);
    });
    g.position.set(x, 0, z); houses.add(g);
  };
  addHouse(-1.5, -13, 6.5, 3.4, 4, [[-2, 1.1, .9, 1.1], [-0.6, 1.1, .9, 1.1], [1.9, 2.5, 1.1, .8], [-1.3, 2.5, 1.1, .8], [1.1, .85, .7, 1.7]]);
  addHouse(-11, -15, 5.5, 3, 4, [[-1.2, 1.1, .8, .9], [1.2, 2.3, .9, .7]]);
  addHouse(8, -15, 5, 3.2, 4, [[0, 2.4, 1, .7], [-1.4, 1, .8, .9]]);

  const pinMat = new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.8, roughness: 0.3, transparent: true, opacity: 0 });
  const pin = new THREE.Group();
  const pinHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), pinMat); pinHead.position.y = 0.42;
  const pinTip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 24), pinMat); pinTip.rotation.x = Math.PI; pinTip.position.y = 0.21;
  pin.add(pinHead, pinTip); lot.add(pin);
  const rippleMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), rippleMat); ripple.rotation.x = -Math.PI / 2; ripple.position.y = 0.03; lot.add(ripple);

  const flags = [];
  const FLAG_DATA = [[-1.4, 0.9, 0xffd23f], [-0.9, -0.8, 0xffd23f], [1.3, 0.7, 0xff3b30], [1.7, -0.6, 0xff3b30], [-0.2, 1.5, 0xff8a00], [0.6, -1.4, 0xff8a00]];
  FLAG_DATA.forEach(([x, z, col]) => {
    const g = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.55, 5), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
    stick.position.y = 0.275; g.add(stick);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.13), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, emissive: col, emissiveIntensity: 0.25 }));
    f.position.set(0.1, 0.49, 0); g.add(f);
    g.position.set(x, 0, z); g.rotation.y = R() * Math.PI; g.scale.setScalar(0.0001);
    g.userData.flag = f; lot.add(g); flags.push(g);
  });
  const paint = new THREE.Group(); lot.add(paint);
  const paintMats = [];
  [[0xffd23f, -1.15, 0.15, 0.6], [0xff3b30, 1.5, 0.05, -0.4], [0xff8a00, 0.2, 0, 1.3]].forEach(([col, x, z, rot]) => {
    const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, depthWrite: false }); paintMats.push(m);
    for (let i = -3; i <= 3; i++) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.3), m);
      dash.rotation.x = -Math.PI / 2; dash.rotation.z = rot;
      dash.position.set(x + Math.sin(rot) * i * 0.42, 0.025, z + Math.cos(rot) * i * 0.42); paint.add(dash);
    }
  });
  const safeMat = new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const safe = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.33, 40), safeMat); safe.rotation.x = -Math.PI / 2; safe.position.y = 0.03; lot.add(safe);

  const arrows = [];
  const arrowTex = arrowTexture();
  [[-3.2, 1.6, 0.5], [3.4, 1.9, -0.6], [-5.5, -1.5, 0.3]].forEach(([x, z, ry]) => {
    const g = new THREE.Group();
    const board = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.02), [white, white, white, white, new THREE.MeshStandardMaterial({ map: arrowTex }), white]));
    board.position.y = 0.55; g.add(board);
    [-0.25, 0.25].forEach((sx) => { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 5), metal); st.position.set(sx, 0.2, 0); g.add(st); });
    g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(0.0001); lot.add(g); arrows.push(g);
  });

  const CONF = isMobile ? 120 : 220;
  const cGeo = new THREE.BufferGeometry(), cPos = new Float32Array(CONF * 3), cCol = new Float32Array(CONF * 3), cVel = [];
  const palette = [new THREE.Color(GOLD), new THREE.Color(0xf4efe4), new THREE.Color(0x8a6a3a)];
  for (let i = 0; i < CONF; i++) {
    const c = palette[i % 3]; cCol.set([c.r, c.g, c.b], i * 3);
    cVel.push(new THREE.Vector3((R() - .5) * 4, 2 + R() * 3.5, (R() - .2) * 3));
  }
  cGeo.setAttribute("position", new THREE.BufferAttribute(cPos, 3));
  cGeo.setAttribute("color", new THREE.BufferAttribute(cCol, 3));
  const confetti = new THREE.Points(cGeo, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, opacity: 0, depthWrite: false }));
  confetti.frustumCulled = false; lot.add(confetti);
  let confettiAt = -1, wasSold = false;

  /* ---------- floating motes (both modes) ---------- */
  const DUST = isMobile ? 220 : 500;
  const dGeo = new THREE.BufferGeometry(), dPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) { dPos[i * 3] = (R() - .5) * 30; dPos[i * 3 + 1] = R() * 12 - 2; dPos[i * 3 + 2] = (R() - .5) * 20; }
  dGeo.setAttribute("position", new THREE.BufferAttribute(dPos, 3));
  const dustMat = new THREE.PointsMaterial({ size: 0.035, color: 0xffe2b8, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, map: softDot });
  const dust = new THREE.Points(dGeo, dustMat); scene.add(dust);

  /* ---------- post-processing ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.6, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ---------- layout ---------- */
  let W = innerWidth, H = innerHeight;
  const visH = (d) => 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H, false); composer.setSize(W, H);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  resize(); addEventListener("resize", resize);

  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener("pointermove", (e) => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; });

  /* ---------- hero camera path: [progress, position, look-at] ---------- */
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const CAM = [
    [0.00, V(6.2, 3.4, 13.5), V(-4.2, 1.7, -5.0)],   // establishing: estate at blue hour, the mark glowing
    [0.10, V(5.6, 4.4, 9.0), V(0.0, 0.2, 0.0)],        // survey from above
    [0.22, V(3.4, 1.4, 5.4), V(0.0, 1.0, 0.0)],        // ground opens
    [0.32, V(3.3, 0.85, 5.6), V(0.0, 1.25, 0.0)],      // low, heroic: the drive
    [0.45, V(-4.4, 1.7, 6.4), V(-0.4, 1.5, 0.0)],     // plumb, from the laser's side
    [0.60, V(-1.5, 3.6, 5.0), V(0.8, 2.6, -0.2)],      // hang, looking down the arm
    [0.75, V(2.2, 1.3, 4.6), V(0.9, 2.3, -0.3)],       // unveil, low front three-quarter
    [0.88, V(4.2, 2.0, 7.6), V(0.3, 2.0, -1.2)],
    [1.00, V(7.2, 2.7, 11.6), V(-0.8, 2.1, -3.4)],     // the finished frontage, house lit behind
  ];
  const cr = (p0, p1, p2, p3, t) => {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  };
  function camAt(p, outPos, outLook) {
    const n = CAM.length; let i = 0;
    while (i < n - 2 && p > CAM[i + 1][0]) i++;
    const a = CAM[Math.max(0, i - 1)], b = CAM[i], c = CAM[i + 1], d = CAM[Math.min(n - 1, i + 2)];
    const t = easeInOut(clamp((p - b[0]) / (c[0] - b[0])));
    for (const [k, out] of [[1, outPos], [2, outLook]]) out.set(cr(a[k].x, b[k].x, c[k].x, d[k].x, t), cr(a[k].y, b[k].y, c[k].y, d[k].y, t), cr(a[k].z, b[k].z, c[k].z, d[k].z, t));
  }

  /* ---------- animation ---------- */
  const t0 = performance.now();
  let last = t0, hp = 0, sp = 0, smoothP = 0, framePending = false, introStart = -1;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
  const panelWorld = new THREE.Vector3();
  const HERO_YAW = 0.32;
  ready();

  function scheduleFrame() {
    if (framePending) return;
    framePending = true;
    requestAnimationFrame(frame);
  }

  function heroFrame(p, u, time, wind) {
    /* p: hero progress 0..1 (smoothed). u: how far into the stats section (camera crane-out). */
    estate.visible = true; skyGroup.visible = true; lot.visible = false;
    scene.background = null;
    scene.fog.color.copy(FOG_HERO); scene.fog.near = 22; scene.fog.far = 95;
    renderer.toneMappingExposure = 1.15;

    // place the sign so the post stands at the world origin, panel turned toward the street
    resetParts();
    rig.scale.setScalar(1);
    rig.rotation.set(0, HERO_YAW, 0);
    rig.position.set(CX * Math.cos(HERO_YAW), CY, -CX * Math.sin(HERO_YAW));

    // ---- lighting: moonlight rim, faint warm fill, later the uplights
    hemi.color.set(0x3b5280); hemi.groundColor.set(0x141a10); hemi.intensity = 1.15;
    key.color.set(0xb4c4ff); key.intensity = 1.7; key.position.set(-7, 10, -5); key.target.position.set(0, 0, 0);
    rim.color.set(0x7ea6ff); rim.intensity = 0.9; rim.position.set(8, 4, -8);
    fill.intensity = 0.35 + smooth(0.2, 0.4, p) * 0.35;

    // ---- 1 · survey (0.04 – 0.22)
    const scan = range(0.05, 0.17, p);
    gridMat.uniforms.uScan.value = scan;
    gridMat.uniforms.uOp.value = smooth(0.03, 0.07, p) * (1 - smooth(0.2, 0.26, p));
    const mark = 1 - smooth(0.23, 0.27, p);
    const pulse = 0.6 + 0.4 * Math.sin(time * 3);
    markerMat.opacity = (p < 0.04 ? pulse : 1) * mark;
    halo.material.opacity = mark * (0.55 + 0.2 * pulse) * (1 - smooth(0.2, 0.25, p));
    const bt = (time * 0.6) % 1; beacon.scale.setScalar(0.15 + bt * 1.1); beacon.material.opacity = (1 - bt) * 0.8 * mark * (1 - smooth(0.05, 0.1, p));
    const rings = smooth(0.09, 0.14, p) * (1 - smooth(0.22, 0.26, p));
    ringA.material.opacity = rings * 0.9; ringB.material.opacity = rings * 0.9;
    ringA.rotation.z = p * 14 + time * 0.3; ringB.rotation.z = -p * 20 - time * 0.4;
    const rs = lerp(1.8, 1, easeOut(range(0.09, 0.15, p))); ringA.scale.setScalar(rs); ringB.scale.setScalar(rs); ticks.scale.setScalar(rs);
    ticks.visible = rings > 0.01;
    const beam = smooth(0.11, 0.15, p) * (1 - smooth(0.21, 0.25, p));
    beamCore.material.opacity = beam; beamHalo.material.opacity = beam * 0.14;
    beamCore.visible = beamHalo.visible = beam > 0.01;

    // ---- 2 · set (0.20 – 0.40)
    const open = easeOut(range(0.2, 0.25, p));
    soil.scale.setScalar(Math.max(0.0001, open)); soilMat.opacity = open;
    hole.scale.setScalar(Math.max(0.0001, open)); holeMat.opacity = open * (1 - smooth(0.3, 0.32, p));
    mound.scale.set(Math.max(0.0001, open), Math.max(0.0001, open), 0.5 * open); moundMat.opacity = smooth(0.22, 0.28, p);
    const sk = range(0.2, 0.3, p);
    updateSoil(sk);
    const drop = range(0.25, 0.31, p);                 // falls, accelerating
    const drive = range(0.31, 0.37, p);                 // hammered home the last few inches
    const post = parts.post.obj;
    post.visible = drop > 0;
    post.scale.setScalar(1);
    post.position.y = parts.post.home.y + lerp(3.6, 0.22, easeIn(drop)) - 0.22 * easeOut(drive);
    post.rotation.y = (1 - easeOut(drop)) * 1.4;
    const impact = range(0.31, 0.39, p);
    shock.forEach((m, i) => { const k = clamp(impact * 1.25 - i * 0.25); m.visible = k > 0 && k < 1; m.scale.setScalar(0.3 + easeOut(k) * (3.2 + i)); m.material.opacity = Math.pow(1 - k, 2) * 0.9; });
    updateDust(range(0.31, 0.42, p));

    // ---- 3 · plumb (0.38 – 0.54): post leans 4°, laser line, then trued
    const lean = 0.07 * (1 - easeInOut(range(0.42, 0.5, p))) * (drop >= 1 ? 1 : 0);
    post.rotation.z = lean; post.position.x = -Math.sin(lean) * 2.0;
    const laser = smooth(0.38, 0.41, p) * (1 - smooth(0.53, 0.56, p));
    laserRig.visible = p > 0.36 && p < 0.58;
    laserRig.scale.setScalar(Math.max(0.0001, easeOut(range(0.36, 0.4, p)) * (1 - easeOut(range(0.55, 0.58, p)))));
    lensM.opacity = laser;
    fanMat.uniforms.uOp.value = laser;
    plumbLineMat.opacity = laser * 0.95;
    // fan: from the lens to the vertical line on the post's face
    laserRig.updateMatrixWorld(); lens.getWorldPosition(tmp);
    const fp = fanGeo.attributes.position.array, dl = Math.hypot(tmp.x, tmp.z) || 1, lx = tmp.x / dl * 0.072, lz = tmp.z / dl * 0.072;
    fp.set([tmp.x, tmp.y, tmp.z, lx, 0.02, lz, lx, 3.45, lz]); fanGeo.attributes.position.needsUpdate = true; fanGeo.computeBoundingSphere();
    plumbLine.position.set(lx * 1.01, 1.8, lz * 1.01); plumbLine.lookAt(tmp.x, 1.8, tmp.z);

    // ---- 4 · hang (0.52 – 0.74)
    const arm = easeOut(range(0.52, 0.58, p)), brc = easeOut(range(0.555, 0.6, p)), capK = range(0.58, 0.62, p), col = easeOut(range(0.535, 0.57, p));
    const A = parts.arm, B = parts.brace, C = parts.cap, CO = parts.collar;
    A.obj.visible = arm > 0.001; A.obj.position.x = A.home.x + (1 - arm) * 3.2; A.obj.position.y = A.home.y + (1 - arm) * 0.6;
    B.obj.visible = brc > 0.001; B.obj.position.set(B.home.x + (1 - brc) * 1.2, B.home.y - (1 - brc) * 0.6, B.home.z + (1 - brc) * 0.8); B.obj.rotation.z = B.homeRot.z + (1 - brc) * 1.2;
    C.obj.visible = capK > 0.001; C.obj.position.y = C.home.y + (1 - bounce(capK)) * 1.4; C.obj.rotation.y = (1 - capK) * 3;
    CO.obj.visible = col > 0.001; CO.obj.position.y = CO.home.y + (1 - col) * 1.2; CO.obj.scale.setScalar(Math.max(0.0001, col));
    bolts.forEach((b, i) => { const k = easeOut(range(0.565 + i * 0.01, 0.6 + i * 0.01, p)); b.position.z = 0.1 + (1 - k) * 0.12; b.rotation.y = (1 - k) * 18; });
    const pk = range(0.61, 0.665, p), settle = range(0.665, 0.76, p);
    swing.visible = pk > 0.001;
    swing.position.y = parts.panel.home.y + (1 - easeOut(pk)) * 2.6;
    swing.rotation.x = (1 - easeOut(pk)) * -0.9 + damped(settle * 1.6, 15, 3.4) * 0.38 + wind;
    swing.rotation.z = damped(settle * 1.6, 11, 4) * 0.05;
    const br = easeOut(range(0.68, 0.71, p));
    parts.brochure.obj.visible = br > 0.001; parts.brochure.obj.scale.setScalar(Math.max(0.0001, br));
    riderOpen.visible = false; slash.scale.setScalar(0.0001);

    // ---- 5 · live (0.72 – 1)
    const up = smooth(0.74, 0.79, p);
    swing.getWorldPosition(panelWorld); panelWorld.y -= 0.72;
    spot.position.set(panelWorld.x + 0.55, 0.08, panelWorld.z + 1.7);
    spot.target.position.copy(panelWorld);
    spot.distance = 7; spot.angle = 0.42; spot.penumbra = 0.7; spot.decay = 1.2;
    spot.intensity = up * 7;
    sheenMat.uniforms.uSweep.value = lerp(-0.4, 1.7, range(0.77, 0.87, p));
    sheenMat.uniforms.uOp.value = smooth(0.76, 0.78, p) * (1 - smooth(0.88, 0.9, p));
    windows.forEach((w, i) => { const k = smooth(0.78 + i * 0.008, 0.82 + i * 0.008, p); w.m.emissiveIntensity = lerp(w.base, 0.95 + (i % 3) * 0.15, k); });
    const lit = smooth(0.78, 0.86, p);
    houseGlow.position.set(-4.5, 2.6, -18.5); houseGlow.intensity = lerp(6, 40, lit);
    washMat.opacity = smooth(0.8, 0.84, p) * 0.9;
    water.material.emissiveIntensity = lerp(0.08, 0.9, smooth(0.82, 0.88, p));
    noiseT.offset.set(time * 0.02, time * 0.013);
    poolGlow.position.set(-5, 1.2, -14.6); poolGlow.intensity = lerp(0.5, 12, smooth(0.82, 0.88, p));
    bollards.forEach((b) => { const k = smooth(0.79 + b.i * 0.009, 0.81 + b.i * 0.009, p); b.capM.emissiveIntensity = k * 4; b.pm.opacity = k * 0.45; });
    lampLight.position.set(10.5, 4.2, 4.0); lampLight.intensity = 14;

    const soldIn = range(0.89, 0.94, p);
    riderSold.visible = soldIn > 0;
    riderSold.position.y = -1.22 + (1 - bounce(soldIn)) * 1.6;
    riderSold.rotation.x = wind * 1.4;
    updateSparks(smooth(0.9, 0.95, p), time);
    bloom.strength = lerp(0.45, 0.7, lit);

    // ---- camera: film path + intro fly-in + crane-out into the next section + handheld breath
    camAt(p, camPos, camLook);
    // portrait screens see a narrower slice: dolly back along the same line of sight
    const portrait = clamp((1.15 - camera.aspect) / 0.65);
    if (portrait > 0) camPos.sub(camLook).multiplyScalar(1 + portrait * 0.75).add(camLook);
    if (introStart < 0) introStart = time;
    const intro = reduced ? 0 : 1 - easeOut((time - introStart - 0.25) / 3.2);
    camPos.x += intro * 9; camPos.y += intro * 6; camPos.z += intro * 14;
    camPos.x += u * 3; camPos.y += u * 4.5; camPos.z += u * 6; camLook.y += u * 1.2;
    camPos.x += mouse.sx * 0.45 + Math.sin(time * 0.31) * 0.06; camPos.y += -mouse.sy * 0.25 + Math.sin(time * 0.43) * 0.04;
    const quake = p > 0.31 ? Math.exp(-(p - 0.31) * 90) * 0.06 : 0;
    camPos.y += Math.sin(time * 70) * quake; camPos.x += Math.cos(time * 53) * quake;
    camera.position.copy(camPos); camera.lookAt(camLook);
    camera.fov = lerp(35, 30, smooth(0.25, 0.4, p) * (1 - smooth(0.6, 0.8, p)));
    // frame the subject away from the copy: right of centre on desktop, high on phones
    if (isMobile) camera.setViewOffset(W, H, 0, H * 0.13, W, H);
    else camera.setViewOffset(W, H, -W * 0.14, 0, W, H);
    camera.updateProjectionMatrix();
    skyGroup.position.copy(camera.position);

    key.target.position.set(0, 0, 0);
    dustMat.opacity = 0.35; dustMat.size = 0.04;
  }

  function updateSoil(k) {
    const { pts, arr, seeds, geo } = soilFx;
    pts.visible = k > 0 && k < 1; if (!pts.visible) return;
    seeds.forEach((s, i) => {
      const t = clamp((k - s.d) / (1 - s.d)) * 0.9;
      const y = 0.03 + s.up * t - 4.6 * t * t;
      const land = y < 0.02;
      arr[i * 3] = Math.cos(s.a) * s.sp * t * (land ? 0.98 : 1); arr[i * 3 + 1] = land ? 0.02 : y; arr[i * 3 + 2] = Math.sin(s.a) * s.sp * t;
      if (t === 0) { arr[i * 3] = 0; arr[i * 3 + 1] = -1; arr[i * 3 + 2] = 0; }
    });
    geo.attributes.position.needsUpdate = true;
    pts.material.opacity = 1 - smooth(0.75, 1, k);
  }
  function updateDust(k) {
    const { pts, arr, seeds, geo } = dustFx;
    pts.visible = k > 0 && k < 1; if (!pts.visible) return;
    const e = easeOut(k);
    seeds.forEach((s, i) => {
      const r = 0.15 + s.sp * e * 1.9, a = s.a + s.sw * e;
      arr[i * 3] = Math.cos(a) * r; arr[i * 3 + 1] = 0.05 + s.up * e * 0.8; arr[i * 3 + 2] = Math.sin(a) * r;
    });
    geo.attributes.position.needsUpdate = true;
    pts.material.opacity = Math.pow(1 - k, 1.6) * 0.32;
  }
  function updateSparks(o, time) {
    const { pts, arr, seeds, geo } = sparkFx;
    pts.visible = o > 0.01; if (!pts.visible) return;
    seeds.forEach((s, i) => {
      const y = (s.y + time * s.sp * 0.35) % 3.8, a = s.a + time * 0.15 * s.sp;
      arr[i * 3] = panelWorld.x + Math.cos(a) * s.rr; arr[i * 3 + 1] = 0.1 + y; arr[i * 3 + 2] = panelWorld.z + Math.sin(a) * s.rr * 0.6;
    });
    geo.attributes.position.needsUpdate = true;
    pts.material.opacity = o * (0.55 + 0.25 * Math.sin(time * 4));
  }

  function frame(now) {
    framePending = false;
    const sc = SC();
    if (document.hidden || !sc.anyVisible) return;
    const time = (now - t0) / 1000;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const ease = reduced ? 1 : 1 - Math.exp(-dt * 7);
    mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;

    const procMode = sc.process > 0 || document.getElementById("process").getBoundingClientRect().top < innerHeight;
    hp += (clamp(sc.hero) - hp) * ease;
    sp += (clamp(sc.stats) - sp) * ease;
    smoothP += ((procMode ? sc.process : 0) - smoothP) * (reduced ? 1 : 0.1);
    const wind = Math.sin(time * 1.3) * 0.03 + Math.sin(time * 2.9) * 0.01;

    let lotO = 0;
    if (!procMode) {
      heroFrame(hp, smooth(0, 1, sp * 1.4), time, wind);
      flags.forEach((f) => f.scale.setScalar(0.0001)); arrows.forEach((a) => a.scale.setScalar(0.0001));
      pinMat.opacity = 0; rippleMat.opacity = 0; safeMat.opacity = 0; paintMats.forEach((m) => (m.opacity = 0));
      wasSold = false; confettiAt = -1;
      poolMat.opacity = 0;
    } else {
      /* ===== PROCESS: install on a lawn ===== */
      estate.visible = false; skyGroup.visible = false; lot.visible = true;
      camera.clearViewOffset(); camera.fov = 35;
      renderer.toneMappingExposure = 1.0; bloom.strength = 0.45;
      hemi.color.set(0x8fa8d8); hemi.groundColor.set(0x1d2a18); hemi.intensity = 0.55;
      key.color.set(0xffe8cc); key.intensity = 2.0; key.position.set(-5, 8, 7);
      rim.color.set(0x6aa2ff); rim.intensity = 1.4; rim.position.set(6, 3, -6);
      fill.intensity = 0; houseGlow.intensity = 0; poolGlow.intensity = 0; lampLight.intensity = 0;
      sheenMat.uniforms.uOp.value = 0; sparkFx.pts.visible = false;
      scene.fog.color.set(0x0a0f18); scene.fog.near = 16; scene.fog.far = 40;
      resetParts();
      parts.collar.obj.visible = false;
      const pp = smoothP;
      const D = isMobile ? 16 : 9.5, vh = visH(D), vw = vh * camera.aspect;
      const signX = isMobile ? 0 : vw * 0.17;
      rig.scale.setScalar(1);
      rig.rotation.set(0, -0.12, 0);
      rig.position.set(signX, CY, 0);
      lot.position.set(signX, 0, 0);
      const orbit = easeInOut(pp);
      const lookY = isMobile ? 1.75 - vh * 0.06 : 1.75;
      camera.position.set(lerp(-2.8, 1.8, orbit) + mouse.sx * 0.35, lerp(3.4, 2.1, orbit) - mouse.sy * 0.25, D);
      camera.updateProjectionMatrix();
      camera.lookAt(0, lookY, 0);
      if (!(scene.background instanceof THREE.Color)) scene.background = new THREE.Color();
      scene.background.lerpColors(BG_HERO, BG_PROC, smooth(0, 0.06, pp));
      dustMat.opacity = 0.25; dustMat.size = 0.035;

      lotO = smooth(0, 0.07, pp);

      const pinK = clamp((pp - 0.02) / 0.1);
      pin.position.set(0, lerp(4, 0, bounce(pinK)), 0);
      pinMat.opacity = smooth(0.01, 0.04, pp) * (1 - smooth(0.32, 0.4, pp));
      pin.rotation.y = time * 1.5;
      const rk = clamp((pp - 0.1) / 0.1);
      ripple.scale.setScalar(0.2 + rk * 1.6); rippleMat.opacity = (1 - rk) * 0.8 * (rk > 0 ? 1 : 0);

      flags.forEach((f, i) => {
        const k = clamp((pp - 0.21 - i * 0.018) / 0.04);
        f.scale.setScalar(Math.max(0.0001, easeOut(k) * (k < 1 ? 1 + Math.sin(k * Math.PI) * 0.3 : 1)));
        f.userData.flag.rotation.y = Math.sin(time * 3 + i) * 0.4;
      });
      paintMats.forEach((m, i) => (m.opacity = smooth(0.24 + i * 0.03, 0.3 + i * 0.03, pp) * 0.85));
      safeMat.opacity = smooth(0.33, 0.37, pp) * (1 - smooth(0.44, 0.48, pp));

      const postK = clamp((pp - 0.4) / 0.06);
      parts.post.obj.position.y = parts.post.home.y + lerp(5, 0, bounce(postK));
      parts.post.obj.rotation.z = (1 - clamp((pp - 0.5) / 0.1)) * 0.078;
      const armK = easeOut(clamp((pp - 0.47) / 0.05));
      for (const n of ["arm", "brace", "cap"]) {
        const p = parts[n];
        p.obj.position.set(p.home.x + (1 - armK) * 3, p.home.y + (1 - armK) * 1.5, p.home.z);
        p.obj.visible = armK > 0.001;
      }
      parts.post.obj.visible = postK > 0.001;
      const panelK = clamp((pp - 0.52) / 0.06);
      swing.visible = panelK > 0.001;
      swing.position.y = parts.panel.home.y + (1 - easeOut(panelK)) * 2.5;
      const settle = clamp((pp - 0.57) / 0.14);
      swing.rotation.x = (1 - panelK) * -1.1 + Math.sin(settle * 18) * 0.35 * (1 - settle) * (panelK >= 1 ? 1 : 0) + wind;
      swing.rotation.z = 0;
      parts.brochure.obj.visible = pp > 0.56;
      parts.brochure.obj.scale.setScalar(Math.max(0.0001, easeOut(clamp((pp - 0.56) / 0.03))));
      spot.distance = 9; spot.angle = 0.5; spot.penumbra = 0.6; spot.decay = 1.2;
      spot.intensity = smooth(0.55, 0.6, pp) * 11;
      spot.position.set(rig.position.x + 0.2, 0.15, 2.2);
      spot.target.position.set(rig.position.x + 0.3, 2.2, 0);
      key.target.position.set(rig.position.x, 0, 0);

      const ohIn = clamp((pp - 0.62) / 0.05), ohOut = clamp((pp - 0.8) / 0.04);
      riderOpen.visible = ohIn > 0 && ohOut < 1;
      riderOpen.position.y = -1.22 + (1 - bounce(ohIn)) * 1.4 - ohOut * 2.2;
      riderOpen.rotation.x = wind * 1.4 + ohOut * 1.4;
      riderOpen.rotation.z = ohOut * 0.6;
      arrows.forEach((a, i) => {
        const k = clamp((pp - 0.65 - i * 0.025) / 0.04) * (1 - clamp((pp - 0.8 - i * 0.01) / 0.03));
        a.scale.setScalar(Math.max(0.0001, easeOut(k)));
      });

      const soldIn = clamp((pp - 0.84) / 0.05);
      riderSold.visible = soldIn > 0;
      riderSold.position.y = -1.22 + (1 - bounce(soldIn)) * 1.6;
      riderSold.rotation.x = wind * 1.4;
      const slashK = clamp((pp - 0.89) / 0.025);
      slash.scale.set(Math.max(0.0001, easeOut(slashK) * (1 + (1 - slashK) * 0.6)), Math.max(0.0001, easeOut(slashK)), 1);
      const sold = pp > 0.9;
      if (sold && !wasSold && !reduced) confettiAt = time;
      wasSold = sold;
      poolMat.opacity = spot.intensity / 11 * 0.3;
    }

    lawnMat.opacity = lotO; walkMat.opacity = lotO;
    houseMats.forEach((m) => (m.opacity = m.userData.window ? lotO * (0.6 + 0.25 * Math.sin(time * 0.7 + m.id)) : lotO));

    if (confettiAt >= 0) {
      const ct = time - confettiAt;
      const a = cGeo.attributes.position.array;
      for (let i = 0; i < CONF; i++) {
        const v = cVel[i];
        a[i * 3] = 0.3 + v.x * ct;
        a[i * 3 + 1] = Math.max(0.02, 2.3 + v.y * ct - 2.9 * ct * ct);
        a[i * 3 + 2] = 0.3 + v.z * ct;
      }
      cGeo.attributes.position.needsUpdate = true;
      confetti.material.opacity = clamp(1 - (ct - 2.2) / 1.2);
      if (ct > 3.5) confettiAt = -2;
    } else confetti.material.opacity = 0;

    const p = dGeo.attributes.position.array;
    for (let i = 0; i < DUST; i++) { p[i * 3 + 1] += 0.0015 + (i % 7) * 0.0002; if (p[i * 3 + 1] > 10) p[i * 3 + 1] = -2; }
    dGeo.attributes.position.needsUpdate = true;
    dust.rotation.y = time * 0.015;

    composer.render();
    scheduleFrame();
  }
  addEventListener("scroll", scheduleFrame, { passive: true });
  addEventListener("resize", scheduleFrame);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && SC().anyVisible) scheduleFrame();
  });
  scheduleFrame();
}

/* ---------------- textures & helpers ---------------- */
const FONT = '"Inter Tight", "Helvetica Neue", Arial, sans-serif';
const SERIF = '"Cormorant Garamond", "Noto Serif SC", Didot, "Times New Roman", serif';

function canvasTex(c, data = false) { const t = new THREE.CanvasTexture(c); t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

function fitText(x, text, maxW, size, weight = 800, family = FONT) {
  let s = size; x.font = `${weight} ${s}px ${family}`;
  while (x.measureText(text).width > maxW && s > 10) { s -= 4; x.font = `${weight} ${s}px ${family}`; }
  return s;
}
function spaced(x, str, cx, y, spacing) {
  const chars = [...str], w = chars.reduce((a, c) => a + x.measureText(c).width, 0) + spacing * (chars.length - 1);
  let px = cx - w / 2; x.textAlign = "left";
  chars.forEach((c) => { x.fillText(c, px, y); px += x.measureText(c).width + spacing; });
}

/* The panel is drawn three times: colour, a metal/roughness map (gold foil is
   metallic and glossy, the navy enamel is not), and a mask for the light sweep. */
function panelTextures(text) {
  const draw = (mode) => {
    const c = document.createElement("canvas"); c.width = 1200; c.height = 800;
    const x = c.getContext("2d");
    const FOIL = mode === "color" ? GOLD_CSS : mode === "orm" ? "rgb(0,70,255)" : "#fff";
    if (mode === "color") {
      const g = x.createLinearGradient(0, 0, 0, 800); g.addColorStop(0, "#14203a"); g.addColorStop(1, "#0a1222");
      x.fillStyle = g;
    } else x.fillStyle = mode === "orm" ? "rgb(0,150,0)" : "#000";
    x.fillRect(0, 0, 1200, 800);
    x.strokeStyle = FOIL; x.fillStyle = FOIL;
    x.lineWidth = 8; x.strokeRect(36, 36, 1128, 728);
    x.lineWidth = 2; x.strokeRect(58, 58, 1084, 684);
    // corner ornaments
    [[58, 58], [1142, 58], [58, 742], [1142, 742]].forEach(([cx, cy]) => { x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4); x.fillRect(-11, -11, 22, 22); x.restore(); });
    x.textBaseline = "alphabetic";
    x.font = `500 38px ${FONT}`; spaced(x, "EXCLUSIVE  LISTING", 600, 188, 12);
    x.fillRect(420, 222, 360, 2);
    const t = text.toUpperCase();
    fitText(x, t, 980, 250, 500, SERIF); x.textAlign = "center"; x.fillText(t, 600, 470);
    x.fillRect(380, 530, 440, 2);
    x.save(); x.translate(600, 531); x.rotate(Math.PI / 4); x.fillRect(-9, -9, 18, 18); x.restore();
    x.font = `italic 500 64px ${SERIF}`; x.textAlign = "center"; x.fillText("By private appointment", 600, 640);
    return c;
  };
  return { color: canvasTex(draw("color")), orm: canvasTex(draw("orm"), true), mask: canvasTex(draw("mask"), true) };
}

function riderTexture(text, bg, fg) {
  const c = document.createElement("canvas"); c.width = 1040; c.height = 240;
  const x = c.getContext("2d");
  x.fillStyle = bg; x.fillRect(0, 0, 1040, 240);
  x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(18, 18, 1004, 204);
  x.fillStyle = fg; x.textAlign = "center"; x.textBaseline = "middle";
  fitText(x, text, 900, 170, 600, SERIF); x.fillText(text, 520, 132);
  return canvasTex(c);
}

function slashTexture() {
  const c = document.createElement("canvas"); c.width = 1200; c.height = 200;
  const x = c.getContext("2d");
  x.fillStyle = GOLD_CSS; x.fillRect(0, 0, 1200, 200);
  x.fillStyle = NAVY; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `600 150px ${SERIF}`;
  x.fillText("SOLD", 600, 112);
  return canvasTex(c);
}

function arrowTexture() {
  const c = document.createElement("canvas"); c.width = 600; c.height = 360;
  const x = c.getContext("2d");
  x.fillStyle = NAVY; x.fillRect(0, 0, 600, 360);
  x.fillStyle = GOLD_CSS; x.textAlign = "center"; x.font = `600 80px ${SERIF}`; x.fillText("OPEN", 300, 100); x.fillText("HOUSE", 300, 180);
  x.beginPath(); x.moveTo(140, 250); x.lineTo(400, 250); x.lineTo(400, 215); x.lineTo(480, 275); x.lineTo(400, 335); x.lineTo(400, 300); x.lineTo(140, 300); x.closePath(); x.fill();
  return canvasTex(c);
}

function grassTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const x = c.getContext("2d");
  x.fillStyle = "#22321b"; x.fillRect(0, 0, 512, 512);
  // mowing stripes
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? "rgba(255,255,255,.025)" : "rgba(0,0,0,.05)"; x.fillRect(i * 64, 0, 64, 512); }
  for (let i = 0; i < 9000; i++) {
    const l = 14 + Math.random() * 16, h = 85 + Math.random() * 30;
    x.strokeStyle = `hsl(${h} 32% ${l}%)`; x.lineWidth = 1;
    const px = Math.random() * 512, py = Math.random() * 512;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - .5) * 3, py - 3 - Math.random() * 5); x.stroke();
  }
  const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function interiorTexture() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 256;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#ffe2b8"); g.addColorStop(0.12, "#c98a4e"); g.addColorStop(0.6, "#7a4a26"); g.addColorStop(1, "#3a2414");
  x.fillStyle = g; x.fillRect(0, 0, 1024, 256);
  // warm pools from pendant lights, furniture silhouettes, a staircase
  for (let i = 0; i < 9; i++) {
    const cx = 60 + i * 115 + Math.random() * 30, rg = x.createRadialGradient(cx, 40, 0, cx, 40, 110);
    rg.addColorStop(0, "rgba(255,236,200,.9)"); rg.addColorStop(1, "rgba(255,200,140,0)");
    x.fillStyle = rg; x.fillRect(cx - 110, 0, 220, 256);
  }
  x.fillStyle = "rgba(20,12,6,.75)";
  for (let i = 0; i < 7; i++) { const w = 70 + Math.random() * 120, cx = Math.random() * 1024; x.fillRect(cx, 190 - Math.random() * 25, w, 80); }
  for (let i = 0; i < 6; i++) x.fillRect(700 + i * 26, 230 - i * 26, 26, 26 + i * 26);
  x.fillStyle = "rgba(255,240,215,.95)"; for (let i = 0; i < 9; i++) x.fillRect(70 + i * 115, 6, 18, 8);
  const t = canvasTex(c); t.wrapS = THREE.RepeatWrapping; return t;
}

function washTexture() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 512;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(64, 512, 0, 64, 512, 520);
  g.addColorStop(0, "rgba(255,214,160,1)"); g.addColorStop(0.5, "rgba(255,190,120,.35)"); g.addColorStop(1, "rgba(255,190,120,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 512);
  return canvasTex(c);
}

function coneTexture() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 256;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "rgba(255,220,170,.9)"); g.addColorStop(1, "rgba(255,220,170,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 256);
  return canvasTex(c);
}

function noiseTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#666"; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    x.strokeStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.35})`; x.lineWidth = 1 + Math.random() * 2;
    x.beginPath(); const px = Math.random() * 256, py = Math.random() * 256;
    x.moveTo(px, py); x.bezierCurveTo(px + 20, py - 10, px + 30, py + 12, px + 50, py); x.stroke();
  }
  const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); return t;
}

function radialTexture(rgb) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.35, `rgba(${rgb},.35)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}
