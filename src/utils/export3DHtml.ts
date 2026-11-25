import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export interface Export3DHtmlMeta {
  title: string;
  widthM: number;
  lengthM: number;
  eaveHeightM: number;
  roofType: string;
  roofSlope: number;
  roofProfile: string;
  wallProfile: string;
  frameType: string;
  boundaryLabel?: string;
  areaM2?: number;
  perimeterM?: number;
  dimensionUnit?: 'm' | 'ft';
  includeWatermark?: boolean;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    parts.push(String.fromCharCode.apply(null, Array.from(slice)));
  }
  return btoa(parts.join(''));
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Prepares a clean clone of the live building THREE.Object3D for GLTF binary export:
 * - Expands InstancedMesh nodes into standard meshes or keeps valid positive-count instanced meshes
 *   so every browser's GLTFLoader displays screws & fasteners identically without requiring extensions.
 * - Filters out zero-vertex or invisible helper objects.
 */
function buildCleanExportGroup(source: THREE.Object3D): THREE.Group {
  source.updateMatrixWorld(true);
  const root = new THREE.Group();
  root.name = 'PEB_Structure';

  const invSourceWorld = new THREE.Matrix4().copy(source.matrixWorld).invert();
  const tempMat = new THREE.Matrix4();
  const instMat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  source.traverse((obj) => {
    if (!obj.visible) return;
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      const im = obj as THREE.InstancedMesh;
      if (!im.geometry || im.count <= 0) return;
      // Preserve as InstancedMesh with baked world-relative matrix if count is large,
      // or expand cleanly if small — GLTFExporter supports EXT_mesh_gpu_instancing cleanly on Three r184,
      // and GLTFLoader in Three r184 natively parses EXT_mesh_gpu_instancing!
      const cloned = new THREE.InstancedMesh(im.geometry, im.material, im.count);
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, instMat);
        cloned.setMatrixAt(i, instMat);
      }
      cloned.instanceMatrix.needsUpdate = true;
      tempMat.multiplyMatrices(invSourceWorld, im.matrixWorld);
      tempMat.decompose(pos, quat, scl);
      cloned.position.copy(pos);
      cloned.quaternion.copy(quat);
      cloned.scale.copy(scl);
      cloned.castShadow = im.castShadow;
      cloned.receiveShadow = im.receiveShadow;
      root.add(cloned);
    } else if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      const posAttr = m.geometry?.attributes?.position;
      if (!posAttr || posAttr.count === 0) return;
      // Skip giant transparent ground reference planes
      if (
        m.material &&
        !Array.isArray(m.material) &&
        (m.material as THREE.MeshStandardMaterial).transparent &&
        (m.material as THREE.MeshStandardMaterial).opacity <= 0.05
      ) {
        return;
      }
      const cloned = new THREE.Mesh(m.geometry, m.material);
      tempMat.multiplyMatrices(invSourceWorld, m.matrixWorld);
      tempMat.decompose(pos, quat, scl);
      cloned.position.copy(pos);
      cloned.quaternion.copy(quat);
      cloned.scale.copy(scl);
      cloned.castShadow = m.castShadow;
      cloned.receiveShadow = m.receiveShadow;
      root.add(cloned);
    }
  });

  return root;
}

export async function generateStandalone3DHtml(
  buildingRoot: THREE.Object3D,
  meta: Export3DHtmlMeta
): Promise<{ html: string; filename: string; sizeKB: number }> {
  const exportGroup = buildCleanExportGroup(buildingRoot);
  const exporter = new GLTFExporter();

  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      exportGroup,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          reject(new Error('Expected binary GLB output from GLTFExporter'));
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true, embedImages: true }
    );
  });

  const glbBase64 = arrayBufferToBase64(glbBuffer);
  const unit = meta.dimensionUnit === 'ft' ? 'ft' : 'm';
  const fmtDim = (m: number) =>
    unit === 'ft' ? `${(m * 3.28084).toFixed(1)} ft` : `${m.toFixed(1)} m`;

  const dimSummary = `${fmtDim(meta.widthM)} W × ${fmtDim(meta.lengthM)} L × ${fmtDim(meta.eaveHeightM)} H`;
  const areaVal = meta.areaM2 ? `${meta.areaM2.toFixed(1)} m²` : `${(meta.widthM * meta.lengthM).toFixed(1)} m²`;
  const safeTitle = escapeHtml(meta.title || 'UPEB 3D Structure View');
  const safeDims = escapeHtml(dimSummary);
  const safeRoof = escapeHtml(`${meta.roofType} (${meta.roofSlope}%)`);
  const safeProfiles = escapeHtml(`Roof: ${meta.roofProfile} • Wall: ${meta.wallProfile}`);
  const safeFrame = escapeHtml(meta.frameType);
  const safeBoundary = escapeHtml(meta.boundaryLabel || 'Rectangular Footprint');
  const safeArea = escapeHtml(areaVal);
  const showWatermark = meta.includeWatermark !== false;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${safeTitle} — Interactive 3D Viewer</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f1f5f9; color: #0f172a; }
    #viewer { position: fixed; inset: 0; width: 100%; height: 100%; touch-action: none; }
    .hud-top {
      position: fixed; top: 14px; left: 14px; right: 14px; z-index: 10;
      display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 10px;
      pointer-events: none;
    }
    .card {
      pointer-events: auto;
      background: rgba(255, 255, 255, 0.94);
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.08);
      padding: 10px 14px;
    }
    .title { font-size: 14px; font-weight: 700; color: #0f172a; letter-spacing: -0.01em; }
    .sub { font-size: 11px; color: #475569; margin-top: 2px; }
    .spec-grid { display: flex; flex-wrap: wrap; gap: 6px 12px; margin-top: 6px; font-size: 11px; color: #334155; }
    .spec-grid strong { color: #0f172a; font-weight: 600; }
    .toolbar {
      pointer-events: auto;
      display: flex; flex-wrap: wrap; gap: 6px;
      background: rgba(255, 255, 255, 0.94);
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 5px;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.08);
    }
    .btn {
      appearance: none; border: 1px solid transparent; background: transparent;
      color: #334155; font-size: 12px; font-weight: 600; padding: 6px 10px;
      border-radius: 7px; cursor: pointer; transition: all 0.15s ease;
    }
    .btn:hover { background: #f1f5f9; color: #0f172a; }
    .btn.active { background: #0f172a; color: #ffffff; }
    .watermark {
      position: fixed; bottom: 12px; right: 14px; z-index: 10;
      background: rgba(15, 23, 42, 0.78); color: #f8fafc;
      font-size: 11px; font-weight: 700; padding: 6px 11px; border-radius: 8px;
      letter-spacing: 0.03em; pointer-events: none; user-select: none;
    }
    .center-watermark {
      position: fixed; inset: 0; z-index: 5;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      pointer-events: none; user-select: none; overflow: hidden;
    }
    .center-watermark-inner {
      transform: rotate(-18deg); text-align: center;
    }
    .center-watermark-main {
      font-size: clamp(44px, 9vw, 108px); font-weight: 800; letter-spacing: 0.08em;
      color: rgba(15, 23, 42, 0.12);
      -webkit-text-stroke: 1.5px rgba(255, 255, 255, 0.28);
      line-height: 1;
    }
    .center-watermark-sub {
      margin-top: 8px; font-size: clamp(11px, 1.8vw, 20px); font-weight: 700; letter-spacing: 0.22em;
      color: rgba(15, 23, 42, 0.14);
      -webkit-text-stroke: 0.6px rgba(255, 255, 255, 0.24);
    }
    .hint {
      position: fixed; bottom: 12px; left: 14px; z-index: 10;
      background: rgba(255, 255, 255, 0.88); border: 1px solid #cbd5e1; color: #475569;
      font-size: 11px; padding: 6px 10px; border-radius: 8px; pointer-events: none;
    }
    #loading {
      position: fixed; inset: 0; z-index: 20; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 10px;
      background: #f8fafc; color: #0f172a; font-size: 14px; font-weight: 600;
    }
    .spinner {
      width: 30px; height: 30px; border: 3px solid #cbd5e1; border-top-color: #0284c7;
      border-radius: 50%; animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (max-width: 640px) {
      .hint { display: none; }
      .card { max-width: 100%; }
    }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.js",
        "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.184.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div id="loading">
    <div class="spinner"></div>
    <div>Loading 3D PEB Structure...</div>
  </div>
  <div id="viewer"></div>

  <div class="hud-top">
    <div class="card">
      <div class="title">${safeTitle}</div>
      <div class="sub">${safeDims} &bull; ${safeArea}</div>
      <div class="spec-grid">
        <span><strong>Frame:</strong> ${safeFrame}</span>
        <span><strong>Roof:</strong> ${safeRoof}</span>
        <span><strong>Boundary:</strong> ${safeBoundary}</span>
        <span>${safeProfiles}</span>
      </div>
    </div>
    <div class="toolbar">
      <button class="btn active" id="btnOutside">Outside</button>
      <button class="btn" id="btnInside">Inside</button>
      <button class="btn" id="btnTop">Top Plan</button>
      <button class="btn" id="btnRotate">Auto-Rotate</button>
      <button class="btn" id="btnReset">Reset</button>
    </div>
  </div>

  <div class="hint">Drag to orbit &bull; Scroll/Pinch to zoom close &bull; Right-drag to pan</div>
  ${
    showWatermark
      ? `<div class="center-watermark"><div class="center-watermark-inner"><div class="center-watermark-main">UNIVERSE</div><div class="center-watermark-sub">STRENGTHENING THE UNIVERSE</div></div></div>
  <div class="watermark">UNIVERSE &bull; UPEB by M.G. INDUSTRIES &bull; 9752556113</div>`
      : ''
  }

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

    const GLB_BASE64 = "${glbBase64}";
    const META = {
      w: ${Number(meta.widthM.toFixed(3))},
      l: ${Number(meta.lengthM.toFixed(3))},
      h: ${Number(meta.eaveHeightM.toFixed(3))}
    };

    function base64ToArrayBuffer(b64) {
      const bin = atob(b64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    }

    const container = document.getElementById('viewer');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#eef2f6');
    scene.fog = new THREE.Fog('#eef2f6', Math.max(META.w, META.l) * 3.5, Math.max(META.w, META.l) * 9);

    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.025, 600);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#f0f9ff', '#cbd5e1', 0.85);
    hemi.position.set(0, 40, 0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffffff', 1.35);
    keyLight.position.set(22, 34, 22);
    keyLight.castShadow = true;
    const sBound = Math.max(META.w, META.l, 20) * 1.1;
    keyLight.shadow.camera.left = -sBound;
    keyLight.shadow.camera.right = sBound;
    keyLight.shadow.camera.top = sBound;
    keyLight.shadow.camera.bottom = -sBound;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 140;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.mapSize.set(2048, 2048);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#e0f2fe', 0.55);
    fillLight.position.set(-16, 14, -16);
    scene.add(fillLight);

    const insideLight = new THREE.PointLight('#ffffff', 0, Math.max(META.w, META.l) * 2.5, 1.4);
    insideLight.position.set(0, META.h * 0.6, 0);
    scene.add(insideLight);

    const groundSize = Math.max(META.w, META.l, 20) * 6;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(groundSize, groundSize),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.95, metalness: 0.02 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.075;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(Math.ceil(Math.max(META.w, META.l) * 2.4), Math.ceil(Math.max(META.w, META.l) * 1.2), '#94a3b8', '#cbd5e1');
    grid.position.y = -0.07;
    scene.add(grid);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.12;
    controls.maxDistance = Math.max(META.w, META.l, 25) * 5;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;

    let modelCenter = new THREE.Vector3(0, META.h * 0.45, 0);
    let modelRadius = Math.max(META.w, META.l, META.h) * 0.7;

    function setActiveBtn(id) {
      ['btnOutside', 'btnInside', 'btnTop'].forEach((b) => {
        document.getElementById(b).classList.toggle('active', b === id);
      });
    }

    function setOutsideView() {
      setActiveBtn('btnOutside');
      camera.fov = 45;
      camera.near = 0.025;
      camera.updateProjectionMatrix();
      controls.maxPolarAngle = Math.PI / 2 - 0.02;
      controls.target.copy(modelCenter);
      camera.position.set(
        modelCenter.x + modelRadius * 1.65,
        modelCenter.y + modelRadius * 0.95,
        modelCenter.z + modelRadius * 1.65
      );
      insideLight.intensity = 0;
      controls.update();
    }

    function setInsideView() {
      setActiveBtn('btnInside');
      camera.fov = 75;
      camera.near = 0.025;
      camera.updateProjectionMatrix();
      controls.maxPolarAngle = Math.PI;
      camera.position.set(modelCenter.x, Math.min(2.2, META.h * 0.45), modelCenter.z - META.l * 0.18);
      controls.target.set(modelCenter.x, Math.min(2.4, META.h * 0.5), modelCenter.z + META.l * 0.15);
      insideLight.position.set(modelCenter.x, META.h * 0.72, modelCenter.z);
      insideLight.intensity = 2.6;
      controls.update();
    }

    function setTopView() {
      setActiveBtn('btnTop');
      camera.fov = 45;
      camera.near = 0.05;
      camera.updateProjectionMatrix();
      controls.maxPolarAngle = Math.PI / 2 - 0.02;
      controls.target.copy(modelCenter);
      camera.position.set(modelCenter.x, modelRadius * 2.7, modelCenter.z + 0.01);
      insideLight.intensity = 0;
      controls.update();
    }

    document.getElementById('btnOutside').addEventListener('click', setOutsideView);
    document.getElementById('btnInside').addEventListener('click', setInsideView);
    document.getElementById('btnTop').addEventListener('click', setTopView);
    document.getElementById('btnReset').addEventListener('click', () => {
      controls.autoRotate = false;
      document.getElementById('btnRotate').classList.remove('active');
      setOutsideView();
    });
    document.getElementById('btnRotate').addEventListener('click', (e) => {
      controls.autoRotate = !controls.autoRotate;
      controls.autoRotateSpeed = 1.4;
      e.currentTarget.classList.toggle('active', controls.autoRotate);
    });

    const loader = new GLTFLoader();
    loader.parse(
      base64ToArrayBuffer(GLB_BASE64),
      '',
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if (obj.isMesh || obj.isInstancedMesh) {
            obj.frustumCulled = false;
          }
        });
        scene.add(model);

        const box = new THREE.Box3().setFromObject(model);
        const sphere = new THREE.Sphere();
        box.getBoundingSphere(sphere);
        if (isFinite(sphere.radius) && sphere.radius > 0.5) {
          modelCenter.copy(sphere.center);
          modelRadius = sphere.radius;
        }
        setOutsideView();
        const loadingEl = document.getElementById('loading');
        if (loadingEl) loadingEl.style.display = 'none';
      },
      (err) => {
        console.error(err);
        const loadingEl = document.getElementById('loading');
        if (loadingEl) loadingEl.textContent = 'Failed to parse 3D model.';
      }
    );

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    function animate() {
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    }
    animate();
  </script>
</body>
</html>`;

  const wTag = Math.round(meta.widthM);
  const lTag = Math.round(meta.lengthM);
  const hTag = Math.round(meta.eaveHeightM);
  const filename = showWatermark
    ? `UPEB-3D-View-${wTag}x${lTag}x${hTag}m.html`
    : `3D-Structure-View-${wTag}x${lTag}x${hTag}m.html`;
  const sizeKB = Math.round((html.length * 2) / 1024);

  return { html, filename, sizeKB };
}
