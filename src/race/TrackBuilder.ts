import * as THREE from 'three';
import { getGraphicsPreset } from '../core/graphicsSettings';
import type { GraphicsPresetConfig, GraphicsQuality } from '../core/graphicsSettings';
import { buildTrackScenery } from './trackScenery';
import {
  createAsphaltPbrSet,
  createDistanceBoardTexture,
  createGuardrailTextures,
  createShoulderPbrSet,
  createSponsorBillboardTexture,
} from './trackTextures';
import type { MinimapPoint, TrackCheckpoint, TrackPointSample } from './types';

export const ROAD_HALF_WIDTH = 9.0;       // 18 m wide racing tarmac (PRESERVED)
export const SHOULDER_WIDTH = 4.5;         // run-off dirt/grass shoulder per side (PRESERVED)
export const BARRIER_HALF_WIDTH = 13.5;    // steel guardrail collision corridor (PRESERVED)
export const TRACK_NAME = 'CIRCUITO DE TESTES 01';

interface SplineSample {
  s: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number; // right normal (world XZ where forward +Z gives left +X, right -X)
  nz: number;
  curvature: number;
  arcLength: number;
}

export interface BuiltTrack {
  group: THREE.Group;
  totalLength: number;
  checkpoints: TrackCheckpoint[];
  minimapPoints: MinimapPoint[];
  minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  getFrameAt: (s: number) => SplineSample;
  findNearestTrackPoint: (x: number, z: number, hintS?: number) => TrackPointSample;
  getStartGridSlot: (gridIndex: number) => { x: number; z: number; heading: number; lateral: number };
  updateCheckpointHighlight: (nextIndex: number) => void;
  setStartLights: (stage: 'off' | 'red1' | 'red2' | 'red3' | 'green') => void;
  update: (timeSec: number, focusX?: number, focusZ?: number) => void;
  dispose: () => void;
}

/**
 * Generates the exact original closed Simcade racing loop.
 * Coordinate convention: +Z forward at start/finish (x=0, z=0), +X left, -X right.
 * PRESERVED 100% unchanged from original track layout!
 */
function buildCleanCircuitCurve(): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [
    new THREE.Vector3(0, 0, -155),
    new THREE.Vector3(0, 0, -20),
    new THREE.Vector3(0, 0, 115),
    new THREE.Vector3(0, 0, 235),
    // Turn 1: sweeping fast curve turning right (-X)
    new THREE.Vector3(-45, 0, 338),
    new THREE.Vector3(-145, 0, 378),
    new THREE.Vector3(-255, 0, 345),
    // Back straight & fast S-bends
    new THREE.Vector3(-335, 0, 250),
    new THREE.Vector3(-320, 0, 130),
    new THREE.Vector3(-245, 0, 45),
    new THREE.Vector3(-280, 0, -70),
    new THREE.Vector3(-355, 0, -165),
    // South technical hairpin
    new THREE.Vector3(-335, 0, -295),
    new THREE.Vector3(-225, 0, -355),
    new THREE.Vector3(-105, 0, -335),
    new THREE.Vector3(-32, 0, -265),
  ];
  return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
}

function createBannerTexture(title: string, subtitle: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 192);
  bg.addColorStop(0, '#0c121b');
  bg.addColorStop(0.5, '#16202e');
  bg.addColorStop(1, '#0c121b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1536, 192);

  // Subtle brushed aluminum sheen & diagonal racing chevrons
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1536, 14);
  ctx.fillRect(0, 178, 1536, 14);
  for (let i = -2; i < 20; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.beginPath();
    ctx.moveTo(i * 95, 0);
    ctx.lineTo(i * 95 + 34, 0);
    ctx.lineTo(i * 95 - 18, 192);
    ctx.lineTo(i * 95 - 52, 192);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic bold 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 768, 82);

  ctx.fillStyle = accent;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(subtitle, 768, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckeredTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const cols = 16;
  const rows = 4;
  const cw = canvas.width / cols;
  const ch = canvas.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ebedf0' : '#1b1f26';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  // Subtle rubber tire scuff across start line
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0.18, 'rgba(18,20,24,0)');
  g.addColorStop(0.28, 'rgba(18,20,24,0.22)');
  g.addColorStop(0.45, 'rgba(18,20,24,0)');
  g.addColorStop(0.72, 'rgba(18,20,24,0.20)');
  g.addColorStop(0.84, 'rgba(18,20,24,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(65, 18);
  ctx.lineTo(135, 18);
  ctx.lineTo(195, 64);
  ctx.lineTo(135, 110);
  ctx.lineTo(65, 110);
  ctx.lineTo(125, 64);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Volumetric-feel daytime atmospheric sky dome with animated drifting FBM cumulus clouds,
 * Rayleigh horizon gradient, Mie sunlight halo, and sunlit cloud tops.
 */
function createSkyDome(): {
  mesh: THREE.Mesh;
  setTime: (t: number) => void;
  dispose: () => void;
} {
  const geo = new THREE.SphereGeometry(1020, 40, 24);
  const uniforms = {
    uSunDir: { value: new THREE.Vector3(0.46, 0.44, 0.77).normalize() },
    uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.06 + vec2(1.7, -1.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Rich sunny cinematic sky gradient (warm pale horizon -> crisp sapphire zenith)
        vec3 horizonWarm = vec3(0.84, 0.89, 0.94);
        vec3 horizonCool = vec3(0.68, 0.82, 0.95);
        float sunAmt = max(dot(d, uSunDir), 0.0);
        vec3 horizon = mix(horizonCool, horizonWarm, pow(sunAmt, 2.2) * 0.72);
        vec3 midSky = vec3(0.28, 0.55, 0.86);
        vec3 zenith = vec3(0.11, 0.32, 0.70);

        vec3 sky = mix(horizon, midSky, pow(h, 0.42));
        sky = mix(sky, zenith, smoothstep(0.32, 0.92, h));

        // Atmospheric Mie solar scatter & crisp sun disc
        sky += vec3(1.0, 0.92, 0.76) * pow(sunAmt, 7.0) * 0.30;
        sky += vec3(1.0, 0.97, 0.88) * smoothstep(0.9965, 0.9994, sunAmt) * 1.45;

        // Multi-layer volumetric-style drifting cumulus clouds
        if (d.y > 0.025) {
          vec2 drift = vec2(uTime * 0.0085, uTime * 0.003);
          vec2 uv1 = d.xz / (d.y + 0.19) * 1.38 + drift;
          float c1 = fbm(uv1 + vec2(2.3, -1.7));
          float mask1 = smoothstep(0.47, 0.74, c1) * smoothstep(0.025, 0.16, d.y);

          // Sample offset toward sun for lit cloud ridges vs cool shaded undersides
          float cLit = fbm(uv1 + uSunDir.xz * 0.16 + vec2(2.3, -1.7));
          float lightTerm = clamp(0.45 + (c1 - cLit) * 2.8 + pow(sunAmt, 3.0) * 0.35, 0.0, 1.0);
          vec3 cloudShadow = vec3(0.64, 0.74, 0.86);
          vec3 cloudBright = vec3(1.0, 0.98, 0.93);
          vec3 cloudCol = mix(cloudShadow, cloudBright, lightTerm);

          // Subtle high wispy cirrus veil
          vec2 uv2 = d.xz / (d.y + 0.32) * 2.6 - drift * 0.45;
          float cirrus = smoothstep(0.58, 0.84, fbm(uv2)) * smoothstep(0.10, 0.40, d.y) * 0.28;
          sky = mix(sky, vec3(0.97, 0.98, 1.0), cirrus);
          sky = mix(sky, cloudCol, mask1 * 0.90);
        }

        // Below horizon atmospheric haze matching valley ground
        if (d.y < 0.0) {
          sky = mix(horizon, vec3(0.32, 0.42, 0.30), clamp(-d.y * 5.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Race_Sky_Dome';
  return {
    mesh,
    setTime: (t: number) => {
      uniforms.uTime.value = t;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export function buildRaceTrack(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  quality: GraphicsQuality = 'high',
): BuiltTrack {
  const preset: GraphicsPresetConfig = getGraphicsPreset(quality);
  const effectiveAniso = Math.min(maxAnisotropy, preset.anisotropyCap);

  const group = new THREE.Group();
  group.name = 'Circuito_Testes_01';
  scene.add(group);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Sample spline densely for smooth geometry & fast nearest-point lookup
  const curve = buildCleanCircuitCurve();
  const totalLength = curve.getLength();
  const SAMPLE_COUNT = 300;
  const samples: SplineSample[] = [];
  const tmpP = new THREE.Vector3();
  const tmpT = new THREE.Vector3();

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const s = i / SAMPLE_COUNT;
    curve.getPointAt(s, tmpP);
    curve.getTangentAt(s, tmpT);
    const lenXZ = Math.hypot(tmpT.x, tmpT.z) || 1;
    const tx = tmpT.x / lenXZ;
    const tz = tmpT.z / lenXZ;
    const nx = tz;
    const nz = -tx;
    samples.push({
      s,
      x: tmpP.x,
      z: tmpP.z,
      tx,
      tz,
      nx,
      nz,
      curvature: 0,
      arcLength: s * totalLength,
    });
  }

  // Signed curvature for corner curbs, chevron boards, and braking markers
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 2 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = samples[(i + 2) % SAMPLE_COUNT];
    const dtx = next.tx - prev.tx;
    const dtz = next.tz - prev.tz;
    samples[i].curvature = samples[i].tx * dtz - samples[i].tz * dtx;
  }

  const getFrameAt = (rawS: number): SplineSample => {
    const wrapped = ((rawS % 1) + 1) % 1;
    const idx = Math.floor(wrapped * SAMPLE_COUNT) % SAMPLE_COUNT;
    return samples[idx];
  };

  const findNearestTrackPoint = (x: number, z: number, hintS?: number): TrackPointSample => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintS !== undefined) {
      const centerIdx = Math.floor((((hintS % 1) + 1) % 1) * SAMPLE_COUNT);
      const window = 20;
      for (let offset = -window; offset <= window; offset++) {
        const idx = (centerIdx + offset + SAMPLE_COUNT) % SAMPLE_COUNT;
        const sp = samples[idx];
        const dx = x - sp.x;
        const dz = z - sp.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = idx;
        }
      }
      if (bestDistSq > 1600) {
        bestDistSq = Infinity;
        for (let i = 0; i < SAMPLE_COUNT; i++) {
          const sp = samples[i];
          const dx = x - sp.x;
          const dz = z - sp.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestIdx = i;
          }
        }
      }
    } else {
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const sp = samples[i];
        const dx = x - sp.x;
        const dz = z - sp.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    const sp = samples[bestIdx];
    const dx = x - sp.x;
    const dz = z - sp.z;
    return {
      s: sp.s,
      x: sp.x,
      z: sp.z,
      tx: sp.tx,
      tz: sp.tz,
      nx: sp.nx,
      nz: sp.nz,
      lateralOffset: dx * sp.nx + dz * sp.nz,
      distance: Math.sqrt(bestDistSq),
    };
  };

  const getStartGridSlot = (gridIndex: number) => {
    const row = Math.floor(gridIndex / 2);
    const col = gridIndex % 2 === 0 ? -1 : 1;
    const distBehind = 8.5 + row * 10.5 + (col === 1 ? 2.8 : 0);
    const s = ((1 - distBehind / totalLength) % 1 + 1) % 1;
    const frame = getFrameAt(s);
    const lateral = col * 3.15;
    return {
      x: frame.x + frame.nx * lateral,
      z: frame.z + frame.nz * lateral,
      heading: Math.atan2(frame.tx, frame.tz),
      lateral,
    };
  };

  // ---------- 1. SKY DOME, ATMOSPHERIC HAZE & GOLDEN-DAYLIGHT RIG ----------
  const skyDome = createSkyDome();
  group.add(skyDome.mesh);
  disposables.push(skyDome);

  scene.background = new THREE.Color('#8ec0e8');
  scene.fog = new THREE.FogExp2('#bdd7ee', preset.fogDensity);

  const hemiLight = new THREE.HemisphereLight('#d6ecff', '#3a5024', 0.78);
  group.add(hemiLight);

  const sunOffset = new THREE.Vector3(165, 160, 260);
  const sunLight = new THREE.DirectionalLight('#ffefc8', 2.85);
  sunLight.position.copy(sunOffset);
  group.add(sunLight);
  group.add(sunLight.target);

  if (!isSoftwareGl && preset.enableShadows) {
    sunLight.castShadow = true;
    const smSize = Math.min(4096, preset.shadowMapSize);
    sunLight.shadow.mapSize.set(smSize, smSize);
    sunLight.shadow.camera.near = 25;
    sunLight.shadow.camera.far = 680;
    const d = 135;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.04;
  }

  const fillLight = new THREE.DirectionalLight('#9dc2ec', 0.58);
  fillLight.position.set(-160, 80, -180);
  group.add(fillLight);

  // ---------- 2. SCULPTED VALLEY TERRAIN, MOUNTAINS & BOTANICAL FORESTS ----------
  const scenery = buildTrackScenery(group, samples, BARRIER_HALF_WIDTH, effectiveAniso, isSoftwareGl, preset);
  disposables.push(scenery);

  // ---------- 3. RIBBON BUILDER HELPER (Preserves exact road & shoulder width) ----------
  const buildRibbon = (
    offsetLeft: number,
    offsetRight: number,
    y: number,
    vRepeatMeters: number,
  ): THREE.BufferGeometry => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const sp = samples[i % SAMPLE_COUNT];
      const lx = sp.x + sp.nx * offsetLeft;
      const lz = sp.z + sp.nz * offsetLeft;
      const rx = sp.x + sp.nx * offsetRight;
      const rz = sp.z + sp.nz * offsetRight;
      const v = (i / SAMPLE_COUNT) * (totalLength / vRepeatMeters);
      positions.push(lx, y, lz, rx, y, rz);
      uvs.push(0, v, 1, v);
      if (i < SAMPLE_COUNT) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    if (norm.getY(0) < 0) {
      const idx = geo.getIndex()!;
      for (let i = 0; i < idx.count; i += 3) {
        const tmp = idx.getX(i + 1);
        idx.setX(i + 1, idx.getX(i + 2));
        idx.setX(i + 2, tmp);
      }
      idx.needsUpdate = true;
      geo.computeVertexNormals();
    }
    return track(geo);
  };

  // Textured Gravel / Earth Shoulders
  const shoulderPbr = createShoulderPbrSet(effectiveAniso);
  track(shoulderPbr.map);
  track(shoulderPbr.normalMap);
  const shoulderMat = track(
    new THREE.MeshStandardMaterial({
      map: shoulderPbr.map,
      normalMap: shoulderPbr.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  const shoulderLeft = new THREE.Mesh(buildRibbon(-BARRIER_HALF_WIDTH - 1.5, -ROAD_HALF_WIDTH + 0.15, -0.02, 10), shoulderMat);
  shoulderLeft.receiveShadow = true;
  group.add(shoulderLeft);

  const shoulderRight = new THREE.Mesh(buildRibbon(ROAD_HALF_WIDTH - 0.15, BARRIER_HALF_WIDTH + 1.5, -0.02, 10), shoulderMat);
  shoulderRight.receiveShadow = true;
  group.add(shoulderRight);

  // High-Resolution PBR Asphalt (albedo + normal + roughness!)
  const asphaltTexSize = preset.id === 'low' ? 512 : 1024;
  const asphaltPbr = createAsphaltPbrSet(effectiveAniso, asphaltTexSize);
  track(asphaltPbr.map);
  track(asphaltPbr.normalMap);
  track(asphaltPbr.roughnessMap);

  const asphaltMat = track(
    new THREE.MeshStandardMaterial({
      map: asphaltPbr.map,
      normalMap: asphaltPbr.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: asphaltPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.06,
      envMapIntensity: 0.85,
    }),
  );
  const roadGeo = buildRibbon(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.0, 24);
  const roadMesh = new THREE.Mesh(roadGeo, asphaltMat);
  roadMesh.receiveShadow = true;
  roadMesh.name = 'Track_Asphalt';
  group.add(roadMesh);

  // ---------- 4. START / FINISH CHECKERED STRIP & GRID BOXES ----------
  const checkerTex = track(createCheckeredTexture());
  const finishStripGeo = track(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2 - 0.6, 3.6));
  finishStripGeo.rotateX(-Math.PI / 2);
  const finishStripMat = track(
    new THREE.MeshStandardMaterial({
      map: checkerTex,
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const startFrame = getFrameAt(0);
  const finishStrip = new THREE.Mesh(finishStripGeo, finishStripMat);
  finishStrip.position.set(startFrame.x, 0.015, startFrame.z);
  finishStrip.rotation.y = Math.atan2(startFrame.tx, startFrame.tz);
  finishStrip.receiveShadow = true;
  group.add(finishStrip);

  const gridLineMat = track(
    new THREE.MeshBasicMaterial({ color: '#e6eaef', transparent: true, opacity: 0.88, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  const gridBarGeo = track(new THREE.PlaneGeometry(2.6, 0.24));
  gridBarGeo.rotateX(-Math.PI / 2);
  const gridSideGeo = track(new THREE.PlaneGeometry(0.22, 1.4));
  gridSideGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const slot = getStartGridSlot(i);
    const box = new THREE.Group();
    box.position.set(slot.x, 0.016, slot.z);
    box.rotation.y = slot.heading;
    const front = new THREE.Mesh(gridBarGeo, gridLineMat);
    front.position.set(0, 0, 2.3);
    const leftSide = new THREE.Mesh(gridSideGeo, gridLineMat);
    leftSide.position.set(-1.2, 0, 1.7);
    const rightSide = new THREE.Mesh(gridSideGeo, gridLineMat);
    rightSide.position.set(1.2, 0, 1.7);
    box.add(front, leftSide, rightSide);
    group.add(box);
  }

  // ---------- 5. CORNER CURBS (ZEBRAS) — Straight stays clean! ----------
  const curbGeo = track(new THREE.BoxGeometry(1.2, 0.14, 2.65));
  const curbRedMat = track(new THREE.MeshStandardMaterial({ color: '#b92629', roughness: 0.72 }));
  const curbWhiteMat = track(new THREE.MeshStandardMaterial({ color: '#eceef1', roughness: 0.76 }));
  const redCurbMats: THREE.Matrix4[] = [];
  const whiteCurbMats: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const sp = samples[i];
    const onMainStraight = Math.abs(sp.x) < 14 && sp.z > -165 && sp.z < 185;
    if (onMainStraight || Math.abs(sp.curvature) < 0.095) continue;
    const yaw = Math.atan2(sp.tx, sp.tz);
    for (const side of [-1, 1]) {
      dummy.position.set(
        sp.x + sp.nx * side * (ROAD_HALF_WIDTH + 0.56),
        0.04,
        sp.z + sp.nz * side * (ROAD_HALF_WIDTH + 0.56),
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1.35);
      dummy.updateMatrix();
      if (i % 2 === 0) redCurbMats.push(dummy.matrix.clone());
      else whiteCurbMats.push(dummy.matrix.clone());
    }
  }

  const addInstances = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    mats: THREE.Matrix4[],
    castShadow = false,
  ) => {
    if (mats.length === 0) return null;
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = castShadow && !isSoftwareGl && preset.enableShadows;
    inst.receiveShadow = true;
    group.add(inst);
    return inst;
  };
  addInstances(curbGeo, curbRedMat, redCurbMats);
  addInstances(curbGeo, curbWhiteMat, whiteCurbMats);

  // ---------- 6. CORRUGATED W-BEAM STEEL GUARDRAILS, POSTS, REFLECTORS & SIGNAGE ----------
  const buildTexturedBarrier = (offset: number, yBottom: number, yTop: number): THREE.BufferGeometry => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const sp = samples[i % SAMPLE_COUNT];
      const px = sp.x + sp.nx * offset;
      const pz = sp.z + sp.nz * offset;
      const u = (i / SAMPLE_COUNT) * (totalLength / 6.0);
      positions.push(px, yBottom, pz, px, yTop, pz);
      uvs.push(u, 0, u, 1);
      if (i < SAMPLE_COUNT) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return track(geo);
  };

  const railPbr = createGuardrailTextures(effectiveAniso);
  track(railPbr.map);
  track(railPbr.normalMap);
  const railMat = track(
    new THREE.MeshStandardMaterial({
      map: railPbr.map,
      normalMap: railPbr.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.38,
      metalness: 0.78,
      side: THREE.DoubleSide,
    }),
  );
  const railLeft = new THREE.Mesh(buildTexturedBarrier(-BARRIER_HALF_WIDTH, 0.36, 0.88), railMat);
  railLeft.castShadow = !isSoftwareGl && preset.enableShadows;
  railLeft.receiveShadow = true;
  group.add(railLeft);
  const railRight = new THREE.Mesh(buildTexturedBarrier(BARRIER_HALF_WIDTH, 0.36, 0.88), railMat);
  railRight.castShadow = !isSoftwareGl && preset.enableShadows;
  railRight.receiveShadow = true;
  group.add(railRight);

  const postGeo = track(new THREE.BoxGeometry(0.16, 1.02, 0.22));
  const postMat = track(new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.56, metalness: 0.65 }));
  const reflectorGeo = track(new THREE.BoxGeometry(0.10, 0.14, 0.08));
  const reflectorAmberMat = track(
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.6, roughness: 0.25 }),
  );
  const lampPostGeo = track(new THREE.CylinderGeometry(0.08, 0.14, 8.6, 8));
  const lampArmGeo = track(new THREE.BoxGeometry(2.6, 0.12, 0.12));
  const lampHeadMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#fef3c7', emissiveIntensity: 0.45 }));

  const postMats: THREE.Matrix4[] = [];
  const reflectorMats: THREE.Matrix4[] = [];
  const lampPostMats: THREE.Matrix4[] = [];
  const lampArmMats: THREE.Matrix4[] = [];
  const fenceMats: THREE.Matrix4[] = [];
  const fenceGeo = track(new THREE.BoxGeometry(0.15, 1.15, 0.15));
  const fenceMat = track(new THREE.MeshStandardMaterial({ color: '#6b5a44', roughness: 0.92 }));

  for (let i = 0; i < SAMPLE_COUNT; i += 2) {
    const sp = samples[i];
    const yaw = Math.atan2(sp.tx, sp.tz);
    for (const side of [-1, 1]) {
      dummy.position.set(
        sp.x + sp.nx * side * (BARRIER_HALF_WIDTH + 0.12),
        0.50,
        sp.z + sp.nz * side * (BARRIER_HALF_WIDTH + 0.12),
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMats.push(dummy.matrix.clone());

      // Roadside reflector studs every other post
      if (i % 4 === 0) {
        dummy.position.set(
          sp.x + sp.nx * side * (BARRIER_HALF_WIDTH - 0.08),
          0.92,
          sp.z + sp.nz * side * (BARRIER_HALF_WIDTH - 0.08),
        );
        dummy.updateMatrix();
        reflectorMats.push(dummy.matrix.clone());
      }

      // Scenic wood safety fence posts further back
      if (i % 6 === 0 && Math.abs(sp.z) > 105) {
        dummy.position.set(
          sp.x + sp.nx * side * (BARRIER_HALF_WIDTH + 5.2),
          0.54,
          sp.z + sp.nz * side * (BARRIER_HALF_WIDTH + 5.2),
        );
        dummy.updateMatrix();
        fenceMats.push(dummy.matrix.clone());
      }
    }

    // Trackside overhead light masts along straight and pit zone
    if (i % 16 === 0 && Math.abs(sp.x) < 35 && sp.z > -150 && sp.z < 180) {
      for (const side of [-1, 1]) {
        dummy.position.set(sp.x + sp.nx * side * (BARRIER_HALF_WIDTH + 1.8), 4.3, sp.z + sp.nz * side * (BARRIER_HALF_WIDTH + 1.8));
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPostMats.push(dummy.matrix.clone());

        dummy.position.set(sp.x + sp.nx * side * (BARRIER_HALF_WIDTH + 0.6), 8.5, sp.z + sp.nz * side * (BARRIER_HALF_WIDTH + 0.6));
        dummy.updateMatrix();
        lampArmMats.push(dummy.matrix.clone());
      }
    }
  }
  addInstances(postGeo, postMat, postMats, true);
  addInstances(reflectorGeo, reflectorAmberMat, reflectorMats);
  addInstances(fenceGeo, fenceMat, fenceMats);
  addInstances(lampPostGeo, postMat, lampPostMats, true);
  addInstances(lampArmGeo, lampHeadMat, lampArmMats);

  // Corner Chevron Warning Signs
  const chevronTex = track(createChevronTexture());
  const chevronGeo = track(new THREE.BoxGeometry(2.6, 1.15, 0.14));
  const chevronMat = track(new THREE.MeshStandardMaterial({ map: chevronTex, roughness: 0.48 }));
  const chevronMats: THREE.Matrix4[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 3) {
    const sp = samples[i];
    if (Math.abs(sp.curvature) < 0.085) continue;
    const outsideSide = sp.curvature > 0 ? 1 : -1;
    dummy.position.set(
      sp.x + sp.nx * outsideSide * (BARRIER_HALF_WIDTH + 1.15),
      1.68,
      sp.z + sp.nz * outsideSide * (BARRIER_HALF_WIDTH + 1.15),
    );
    dummy.lookAt(sp.x - sp.tx * 8, 1.68, sp.z - sp.tz * 8);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    chevronMats.push(dummy.matrix.clone());
  }
  addInstances(chevronGeo, chevronMat, chevronMats, true);

  // Braking Distance Marker Boards approaching Turn 1 (200m, 100m, 50m)
  const distBoardGeo = track(new THREE.BoxGeometry(1.75, 1.32, 0.12));
  const boardDefs: Array<{ z: number; label: string }> = [
    { z: 148, label: '200' },
    { z: 192, label: '100' },
    { z: 222, label: '50' },
  ];
  boardDefs.forEach(({ z, label }) => {
    const bTex = track(createDistanceBoardTexture(label));
    const bMat = track(new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.45 }));
    const board = new THREE.Mesh(distBoardGeo, bMat);
    board.position.set(-(BARRIER_HALF_WIDTH + 1.3), 1.55, z);
    board.rotation.y = Math.PI; // faces oncoming cars heading +Z
    board.castShadow = !isSoftwareGl && preset.enableShadows;
    const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 1.3, 0.14)), postMat);
    leg.position.set(-(BARRIER_HALF_WIDTH + 1.3), 0.65, z);
    group.add(board, leg);
  });

  // Original Fictional FURY GRID Trackside Billboards
  const sponsorSpecs = [
    { s: 0.08, side: 1, title: 'FURY GRID', sub: 'REAL RACING EXPERIENCE', bg: '#0b1120', accent: '#2563eb' },
    { s: 0.19, side: -1, title: 'APEX PRO', sub: 'AERO & CHASSIS TUNING', bg: '#18181b', accent: '#ef4444' },
    { s: 0.36, side: 1, title: 'NITRO X', sub: 'HIGH OUTPUT BOOST', bg: '#082f49', accent: '#38bdf8' },
    { s: 0.56, side: -1, title: 'GRID TIRES', sub: 'MAX GRIP COMPOUNDS', bg: '#1c1917', accent: '#facc15' },
    { s: 0.78, side: 1, title: 'FURY GRID', sub: 'CAMPEONATO MUNDIAL', bg: '#0f172a', accent: '#eab308' },
  ];
  const bbGeo = track(new THREE.BoxGeometry(7.2, 2.25, 0.25));
  sponsorSpecs.forEach((b) => {
    const sp = getFrameAt(b.s);
    const tex = track(createSponsorBillboardTexture(b.title, b.sub, b.bg, b.accent));
    const mat = track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
    const board = new THREE.Mesh(bbGeo, mat);
    const bx = sp.x + sp.nx * b.side * (BARRIER_HALF_WIDTH + 3.2);
    const bz = sp.z + sp.nz * b.side * (BARRIER_HALF_WIDTH + 3.2);
    board.position.set(bx, 2.45, bz);
    board.lookAt(sp.x - sp.tx * 12, 2.45, sp.z - sp.tz * 12);
    board.castShadow = !isSoftwareGl && preset.enableShadows;
    group.add(board);

    for (const lo of [-2.4, 2.4]) {
      const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 2.4, 0.22)), postMat);
      leg.position.set(bx + sp.tx * lo, 1.2, bz + sp.tz * lo);
      group.add(leg);
    }
  });

  // Distant trackside observation towers for authentic circuit density
  const buildObservationTower = (s: number, side: number) => {
    const f = getFrameAt(s);
    const tower = new THREE.Group();
    const tx = f.x + f.nx * side * (BARRIER_HALF_WIDTH + 11.5);
    const tz = f.z + f.nz * side * (BARRIER_HALF_WIDTH + 11.5);
    const baseY = scenery.getTerrainHeight(tx, tz);
    tower.position.set(tx, baseY, tz);
    tower.rotation.y = Math.atan2(f.tx, f.tz);

    const frameMat = track(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.7 }));
    const boothMat = track(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 }));
    const glassMat = track(new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.12, metalness: 0.8 }));

    for (const lx of [-1.4, 1.4]) {
      for (const lz of [-1.4, 1.4]) {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 7.2, 0.28)), frameMat);
        leg.position.set(lx, 3.6, lz);
        tower.add(leg);
      }
    }
    const booth = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 2.6, 3.8)), boothMat);
    booth.position.y = 8.4;
    booth.castShadow = !isSoftwareGl && preset.enableShadows;
    const win = new THREE.Mesh(track(new THREE.BoxGeometry(3.92, 1.2, 3.92)), glassMat);
    win.position.y = 8.65;
    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(4.5, 0.35, 4.5)), frameMat);
    roof.position.y = 9.85;
    tower.add(booth, win, roof);
    group.add(tower);
  };
  buildObservationTower(0.30, 1);
  buildObservationTower(0.66, -1);

  // ---------- 7. UPGRADED STEEL-TRUSS START/FINISH GANTRY WITH LIVE LIGHT PODS ----------
  const startGantry = new THREE.Group();
  startGantry.position.set(startFrame.x, 0, startFrame.z);
  startGantry.rotation.y = Math.atan2(startFrame.tx, startFrame.tz);

  const trussDarkMat = track(new THREE.MeshStandardMaterial({ color: '#1c2430', roughness: 0.38, metalness: 0.82 }));
  const steelTrimMat = track(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.32, metalness: 0.85 }));

  // Bolted concrete plinth bases + vertical lattice side towers
  const plinthGeo = track(new THREE.BoxGeometry(2.1, 0.75, 2.2));
  const plinthMat = track(new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.86 }));
  for (const side of [-1, 1]) {
    const px = side * (ROAD_HALF_WIDTH + 2.5);
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set(px, 0.375, 0);
    startGantry.add(plinth);

    // 4 corner steel tower columns + horizontal & diagonal braces
    for (const cx of [-0.55, 0.55]) {
      for (const cz of [-0.55, 0.55]) {
        const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 9.2, 0.24)), trussDarkMat);
        col.position.set(px + cx, 4.9, cz);
        col.castShadow = !isSoftwareGl && preset.enableShadows;
        startGantry.add(col);
      }
    }
    for (let h = 1.6; h <= 8.6; h += 1.75) {
      const brace = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 0.16, 1.3)), steelTrimMat);
      brace.position.set(px, h, 0);
      startGantry.add(brace);
    }
  }

  // Overhead truss banner bridge
  const bannerTex = track(createBannerTexture('CIRCUITO DE TESTES 01', 'LARGADA  ·  CHEGADA', '#facc15'));
  const bannerMat = track(new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.38, metalness: 0.18 }));
  const bridgeWidth = ROAD_HALF_WIDTH * 2 + 6.4;
  const gantryBridge = new THREE.Mesh(
    track(new THREE.BoxGeometry(bridgeWidth, 2.55, 1.85)),
    [trussDarkMat, trussDarkMat, trussDarkMat, trussDarkMat, bannerMat, bannerMat],
  );
  gantryBridge.position.set(0, 8.2, 0);
  gantryBridge.castShadow = !isSoftwareGl && preset.enableShadows;
  startGantry.add(gantryBridge);

  // Overhead truss walkway rail
  const catwalk = new THREE.Mesh(track(new THREE.BoxGeometry(bridgeWidth + 0.6, 0.22, 2.3)), trussDarkMat);
  catwalk.position.set(0, 9.65, 0);
  startGantry.add(catwalk);

  // Live 5-light start countdown gantry pod (synced to race countdown!)
  const podHousing = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 0.92, 0.78)), trussDarkMat);
  podHousing.position.set(0, 6.42, -0.78);
  startGantry.add(podHousing);
  const startBulbGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 16));
  startBulbGeo.rotateX(Math.PI / 2);
  const startBulbMats: THREE.MeshStandardMaterial[] = [];
  for (let b = 0; b < 5; b++) {
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: '#27272a',
        emissive: '#ef4444',
        emissiveIntensity: 0,
        roughness: 0.2,
      }),
    );
    startBulbMats.push(mat);
    const bulb = new THREE.Mesh(startBulbGeo, mat);
    bulb.position.set((b - 2) * 1.15, 6.42, -1.16);
    startGantry.add(bulb);
  }

  const setStartLights = (stage: 'off' | 'red1' | 'red2' | 'red3' | 'green') => {
    startBulbMats.forEach((m, idx) => {
      if (stage === 'green') {
        m.color.set('#22c55e');
        m.emissive.set('#4ade80');
        m.emissiveIntensity = 2.6;
      } else if (stage === 'red3') {
        m.color.set('#ef4444');
        m.emissive.set('#ef4444');
        m.emissiveIntensity = 2.6;
      } else if (stage === 'red2') {
        const on = idx <= 3;
        m.color.set(on ? '#ef4444' : '#27272a');
        m.emissive.set('#ef4444');
        m.emissiveIntensity = on ? 2.6 : 0;
      } else if (stage === 'red1') {
        const on = idx <= 1;
        m.color.set(on ? '#ef4444' : '#27272a');
        m.emissive.set('#ef4444');
        m.emissiveIntensity = on ? 2.6 : 0;
      } else {
        m.color.set('#27272a');
        m.emissiveIntensity = 0;
      }
    });
  };
  group.add(startGantry);

  // ---------- 8. UPGRADED PIT BUILDING & SPECTATOR GRANDSTANDS ----------
  const buildStand = (side: number, zCenter: number, length: number, isPitBuilding: boolean) => {
    const standGroup = new THREE.Group();
    const xPos = side * (BARRIER_HALF_WIDTH + 14.5);
    standGroup.position.set(xPos, 0, zCenter);
    standGroup.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;

    const concreteMat = track(new THREE.MeshStandardMaterial({ color: '#c4ccd6', roughness: 0.84 }));
    const darkRoofMat = track(new THREE.MeshStandardMaterial({ color: '#222d3d', roughness: 0.45, metalness: 0.55 }));
    const accentMat = track(new THREE.MeshStandardMaterial({ color: isPitBuilding ? '#2563eb' : '#b91c1c', roughness: 0.42 }));
    const glassMat = track(new THREE.MeshPhysicalMaterial({ color: '#1e3a5f', roughness: 0.1, metalness: 0.82, clearcoat: 1.0 }));

    if (isPitBuilding) {
      const body = new THREE.Mesh(track(new THREE.BoxGeometry(length, 9.2, 12.5)), concreteMat);
      body.position.y = 4.6;
      body.castShadow = !isSoftwareGl && preset.enableShadows;
      body.receiveShadow = true;
      standGroup.add(body);

      const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(length + 0.5, 0.95, 13.0)), accentMat);
      stripe.position.y = 4.4;
      standGroup.add(stripe);

      const upperGlass = new THREE.Mesh(track(new THREE.BoxGeometry(length - 4, 2.8, 0.35)), glassMat);
      upperGlass.position.set(0, 6.7, 6.32);
      standGroup.add(upperGlass);

      // Cantilevered overhang roof
      const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(length + 3, 0.45, 16.5)), darkRoofMat);
      canopy.position.set(0, 9.3, 1.8);
      canopy.castShadow = !isSoftwareGl && preset.enableShadows;
      standGroup.add(canopy);

      // Roll-up pit garage bays
      const bayMat = track(new THREE.MeshStandardMaterial({ color: '#181e28', roughness: 0.72 }));
      for (let b = -3; b <= 3; b++) {
        const bay = new THREE.Mesh(track(new THREE.BoxGeometry(7.0, 3.55, 0.42)), bayMat);
        bay.position.set(b * 9.5, 1.78, 6.22);
        standGroup.add(bay);
      }

      // Race control glass box perched on center roof
      const ctrl = new THREE.Mesh(track(new THREE.BoxGeometry(12, 3.6, 8.5)), glassMat);
      ctrl.position.set(14, 11.2, 1.5);
      const ctrlCap = new THREE.Mesh(track(new THREE.BoxGeometry(13.2, 0.45, 9.5)), darkRoofMat);
      ctrlCap.position.set(14, 13.15, 1.5);
      standGroup.add(ctrl, ctrlCap);
    } else {
      for (let step = 0; step < 6; step++) {
        const tier = new THREE.Mesh(track(new THREE.BoxGeometry(length, 1.15, 2.25)), concreteMat);
        tier.position.set(0, 0.6 + step * 1.05, -step * 1.95 + 3.4);
        tier.receiveShadow = true;
        standGroup.add(tier);
      }
      const roof = new THREE.Mesh(track(new THREE.BoxGeometry(length + 2.4, 0.45, 13.6)), darkRoofMat);
      roof.position.set(0, 9.8, -1.6);
      roof.rotation.x = 0.08;
      roof.castShadow = !isSoftwareGl && preset.enableShadows;
      standGroup.add(roof);
      const fascia = new THREE.Mesh(track(new THREE.BoxGeometry(length + 2.6, 0.85, 0.5)), accentMat);
      fascia.position.set(0, 9.25, 5.15);
      standGroup.add(fascia);
    }
    group.add(standGroup);
  };
  buildStand(1, -18, 76, true);
  buildStand(-1, -12, 86, false);
  buildStand(-1, 88, 62, false);

  // ---------- 9. CHECKPOINT GATES (8 ordered checkpoints — EXACT ORIGINAL POSITIONS) ----------
  const CHECKPOINT_COUNT = 8;
  const checkpoints: TrackCheckpoint[] = [];
  const cpArchMeshes: Array<{ mat: THREE.MeshStandardMaterial; ringMat: THREE.MeshStandardMaterial }> = [];
  const cpBannerTex = track(createBannerTexture('CHECKPOINT', 'FURY GRID CIRCUIT', '#facc15'));

  for (let i = 0; i < CHECKPOINT_COUNT; i++) {
    const s = i / CHECKPOINT_COUNT;
    const f = getFrameAt(s);
    checkpoints.push({
      index: i,
      s,
      x: f.x,
      z: f.z,
      tx: f.tx,
      tz: f.tz,
      nx: f.nx,
      nz: f.nz,
      halfWidth: ROAD_HALF_WIDTH,
    });

    if (i === 0) {
      cpArchMeshes.push({
        mat: bannerMat,
        ringMat: track(new THREE.MeshStandardMaterial({ color: '#facc15' })),
      });
      continue;
    }

    const gate = new THREE.Group();
    gate.position.set(f.x, 0, f.z);
    gate.rotation.y = Math.atan2(f.tx, f.tz);

    const archMat = track(
      new THREE.MeshStandardMaterial({
        color: '#253042',
        roughness: 0.42,
        metalness: 0.72,
        emissive: new THREE.Color('#000000'),
        emissiveIntensity: 0,
      }),
    );
    const ringMat = track(
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: new THREE.Color('#facc15'),
        emissiveIntensity: 0.15,
        roughness: 0.32,
      }),
    );
    cpArchMeshes.push({ mat: archMat, ringMat });

    const sidePillarGeo = track(new THREE.BoxGeometry(0.95, 7.2, 1.15));
    const lp = new THREE.Mesh(sidePillarGeo, archMat);
    lp.position.set(-ROAD_HALF_WIDTH - 1.95, 3.6, 0);
    const rp = new THREE.Mesh(sidePillarGeo, archMat);
    rp.position.set(ROAD_HALF_WIDTH + 1.95, 3.6, 0);
    gate.add(lp, rp);

    const topMat = track(new THREE.MeshStandardMaterial({ map: cpBannerTex, roughness: 0.42 }));
    const topBar = new THREE.Mesh(
      track(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 4.8, 1.65, 1.25)),
      [archMat, archMat, archMat, archMat, topMat, topMat],
    );
    topBar.position.set(0, 6.75, 0);
    gate.add(topBar);

    const glowStrip = new THREE.Mesh(track(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 0.95)), ringMat);
    glowStrip.rotation.x = -Math.PI / 2;
    glowStrip.position.set(0, 0.025, 0);
    gate.add(glowStrip);

    group.add(gate);
  }

  const updateCheckpointHighlight = (nextIndex: number) => {
    cpArchMeshes.forEach((entry, idx) => {
      if (idx === nextIndex) {
        entry.ringMat.color.set('#fde047');
        entry.ringMat.emissive.set('#facc15');
        entry.ringMat.emissiveIntensity = 1.65;
        entry.mat.emissive.set('#f59e0b');
        entry.mat.emissiveIntensity = 0.25;
      } else {
        entry.ringMat.color.set('#e5e7eb');
        entry.ringMat.emissive.set('#facc15');
        entry.ringMat.emissiveIntensity = 0.08;
        entry.mat.emissive.set('#000000');
        entry.mat.emissiveIntensity = 0;
      }
    });
  };
  updateCheckpointHighlight(1);

  // ---------- 10. MINIMAP POLYLINE & BOUNDS (PRESERVED!) ----------
  const minimapPoints: MinimapPoint[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i += 2) {
    const sp = samples[i];
    minimapPoints.push({ x: sp.x, z: sp.z });
    if (sp.x < minX) minX = sp.x;
    if (sp.x > maxX) maxX = sp.x;
    if (sp.z < minZ) minZ = sp.z;
    if (sp.z > maxZ) maxZ = sp.z;
  }

  const update = (timeSec: number, focusX = 0, focusZ = 0) => {
    skyDome.setTime(timeSec);
    scenery.updateWind(timeSec);
    // Keep directional sun shadow frustum centered around player car for crisp shadows everywhere!
    sunLight.target.position.set(focusX, 0, focusZ);
    sunLight.position.set(focusX + sunOffset.x, sunOffset.y, focusZ + sunOffset.z);
  };

  return {
    group,
    totalLength,
    checkpoints,
    minimapPoints,
    minimapBounds: { minX, maxX, minZ, maxZ },
    getFrameAt,
    findNearestTrackPoint,
    getStartGridSlot,
    updateCheckpointHighlight,
    setStartLights,
    update,
    dispose: () => {
      scene.remove(group);
      disposables.forEach((d) => d.dispose());
    },
  };
}
