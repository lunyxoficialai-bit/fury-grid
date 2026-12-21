import * as THREE from 'three';
import type { GraphicsPresetConfig } from '../core/graphicsSettings';
import {
  createBarkTexture,
  createGrassTuftTexture,
  createLeafClusterTexture,
  createPalmFrondTexture,
  createTerrainPbrSet,
} from './trackTextures';

export interface ScenerySample {
  s: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  curvature: number;
}

export interface BuiltScenery {
  group: THREE.Group;
  updateWind: (timeSec: number) => void;
  getTerrainHeight: (x: number, z: number) => number;
  dispose: () => void;
}

function makeRand(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Smooth organic 2D noise helper for valley heightfields & mountain ridges */
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2(x: number, z: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * smoothNoise(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.48;
  }
  return v;
}

/**
 * Injects gentle GPU vertex wind sway into any alpha-cutout botanical MeshStandardMaterial
 * while preserving full PBR sunlight, shadows, and fog.
 */
function attachWindShader(
  mat: THREE.MeshStandardMaterial,
  uniformTime: { value: number },
  strength: number,
  heightFactor: number,
) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uniformTime;
    shader.uniforms.uWindStrength = { value: strength };
    shader.uniforms.uWindHeight = { value: heightFactor };
    shader.vertexShader =
      `uniform float uWindTime;\nuniform float uWindStrength;\nuniform float uWindHeight;\n` +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float wPhase = uWindTime * 1.45;
      #ifdef USE_INSTANCING
        wPhase += instanceMatrix[3].x * 0.08 + instanceMatrix[3].z * 0.06;
      #endif
      float hMask = clamp((transformed.y + 0.15) * uWindHeight, 0.0, 1.4);
      transformed.x += sin(wPhase + transformed.y * 0.6) * uWindStrength * hMask;
      transformed.z += cos(wPhase * 0.85 + transformed.x * 0.5) * uWindStrength * 0.7 * hMask;
      `,
    );
  };
}

/**
 * Builds an arched, subdivided botanical card geometry for pinnate palm fronds
 * extending outward from origin (0,0,0) along +Z with natural downward droop.
 */
function createArchedFrondCard(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.75, 4.9, 2, 7);
  // Shift base to z=0, tip to z=4.9, lying flat in XZ
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, 2.45);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const t = z / 4.9;
    // Natural graceful upward spring then downward arch + subtle V-fold along midrib
    const archY = 0.82 * t - 1.65 * t * t;
    const vFold = -Math.abs(x) * 0.22;
    pos.setY(i, archY + vFold);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a multi-card cross-angled botanical foliage cluster (6 planes) so
 * broadleaf tree crowns look lacy, volumetric, and photoreal from EVERY angle
 * (zero low-poly icosahedron or sphere primitives!).
 */
function createMultiCardCrownGeo(radius: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vOffset = 0;

  const cards = [
    { rx: 0, ry: 0, rz: 0, oy: 0, s: 1.0 },
    { rx: 0, ry: Math.PI / 3, rz: 0.14, oy: 0.12, s: 0.96 },
    { rx: 0, ry: (Math.PI * 2) / 3, rz: -0.14, oy: -0.05, s: 0.98 },
    { rx: 0.88, ry: 0.35, rz: 0, oy: 0.38, s: 0.88 },
    { rx: -0.82, ry: 2.1, rz: 0, oy: 0.22, s: 0.86 },
    { rx: Math.PI / 2, ry: 0.2, rz: 0, oy: 0.45, s: 0.92 },
  ];

  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (const c of cards) {
    const hs = radius * c.s;
    e.set(c.rx, c.ry, c.rz);
    m.makeRotationFromEuler(e);

    const corners: Array<[number, number, number, number, number]> = [
      [-hs, -hs, 0, 0, 0],
      [hs, -hs, 0, 1, 0],
      [hs, hs, 0, 1, 1],
      [-hs, hs, 0, 0, 1],
    ];
    for (const [cx, cy, cz, u, v] of corners) {
      p.set(cx, cy, cz).applyMatrix4(m);
      p.y += c.oy * radius;
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
      // Upward-biased radial normals produce lush soft sunlit tree canopy shading!
      n.set(p.x, p.y + radius * 0.75, p.z).normalize();
      normals.push(n.x, n.y, n.z);
    }
    indices.push(vOffset, vOffset + 1, vOffset + 2, vOffset, vOffset + 2, vOffset + 3);
    vOffset += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds crossed tall grass tuft cards pivoted at y = 0 (sits flush on ground).
 */
function createGrassTuftGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  for (let k = 0; k < 3; k++) {
    const ang = (k / 3) * Math.PI;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const hw = 0.85;
    const h = 1.15;
    const pts: Array<[number, number, number, number]> = [
      [-hw * ca, 0, -hw * sa, 0],
      [hw * ca, 0, hw * sa, 1],
      [hw * ca, h, hw * sa, 1],
      [-hw * ca, h, -hw * sa, 0],
    ];
    for (const [px, py, pz, u] of pts) {
      positions.push(px, py, pz);
      uvs.push(u, py > 0 ? 1 : 0);
      normals.push(0, 1, 0);
    }
    indices.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
    vOff += 4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds the entire lush valley terrain, layered mountain ranges,
 * alpha-cutout palm/broadleaf/pine forests, shrubs, grass tufts, and rock outcrops
 * while keeping the exact racing track & pit zones 100% clear and flat.
 */
export function buildTrackScenery(
  parentGroup: THREE.Group,
  samples: ScenerySample[],
  barrierHalfWidth: number,
  maxAniso: number,
  isSoftwareGl: boolean,
  preset: GraphicsPresetConfig,
): BuiltScenery {
  const group = new THREE.Group();
  group.name = 'Cinematic_Scenery';
  parentGroup.add(group);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const windTime = { value: 0 };
  const rand = makeRand(20261221);
  const sampleCount = samples.length;

  // Fast track distance check for heightfield flattening & clear vegetation placement
  const minDistToTrack = (x: number, z: number): number => {
    let bestSq = Infinity;
    for (let i = 0; i < sampleCount; i += 2) {
      const sp = samples[i];
      const dx = x - sp.x;
      const dz = z - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestSq) bestSq = d2;
    }
    return Math.sqrt(bestSq);
  };

  const isPitOrGrandstandZone = (x: number, z: number): boolean => {
    if (x > -28 && x < 50 && z > -80 && z < 55) return true; // Pit building & tower
    if (x > -52 && x < -14 && z > -80 && z < 145) return true; // Grandstands
    return false;
  };

  // Sculpted continuous 3D valley terrain height function (gentle lush rolling hills — NEVER blocks sky!)
  const getTerrainHeight = (x: number, z: number): number => {
    const dist = minDistToTrack(x, z);
    const flatMargin = barrierHalfWidth + 14;
    if (dist <= flatMargin || isPitOrGrandstandZone(x, z)) {
      return -0.10;
    }
    const tRise = Math.min(1, (dist - flatMargin) / 110);
    const smoothRise = tRise * tRise * (3 - 2 * tRise);
    const hill = fbm2(x * 0.0052 + 3.1, z * 0.0052 - 1.9);
    const detail = fbm2(x * 0.015, z * 0.015) * 4.2;

    const cx = x + 175;
    const cz = z + 5;
    const radial = Math.hypot(cx, cz);
    const rimRise = Math.min(1, Math.max(0, (radial - 340) / 300));
    const bowl = rimRise * rimRise * 32;

    return -0.10 + smoothRise * (hill * 16 + detail) + bowl * (0.65 + hill * 0.5);
  };

  // ---------- 1. SCULPTED 3D VALLEY TERRAIN MESH (Vertex-colored lush grass/earth/rock!) ----------
  const terrainSize = 1320;
  const segs = isSoftwareGl ? 68 : 112;
  const terrainGeo = track(new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs));
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();
  const colMeadow = new THREE.Color('#6c8b3f');
  const colDeepGrass = new THREE.Color('#2f4c1e');
  const colWarmEarth = new THREE.Color('#7f6c47');
  const colRock = new THREE.Color('#5a5e5a');

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i) - 175;
    const vz = posAttr.getZ(i) - 5;
    const vy = getTerrainHeight(vx, vz);
    posAttr.setXYZ(i, vx, vy, vz);
  }
  terrainGeo.computeVertexNormals();
  const normAttr = terrainGeo.getAttribute('normal') as THREE.BufferAttribute;

  for (let i = 0; i < posAttr.count; i++) {
    const vy = posAttr.getY(i);
    const ny = normAttr.getY(i);
    const nPatch = fbm2(posAttr.getX(i) * 0.012, posAttr.getZ(i) * 0.012);
    cTmp.copy(colDeepGrass).lerp(colMeadow, Math.min(1, Math.max(0, nPatch * 1.2)));
    if (vy > 3 && vy < 28) {
      cTmp.lerp(colWarmEarth, Math.max(0, (nPatch - 0.58) * 1.1));
    }
    if (ny < 0.88 || vy > 32) {
      const rockMix = Math.min(1, Math.max((0.88 - ny) * 3.8, (vy - 32) / 36));
      cTmp.lerp(colRock, rockMix * 0.65);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainPbr = createTerrainPbrSet(maxAniso);
  track(terrainPbr.map);
  track(terrainPbr.normalMap);

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      map: terrainPbr.map,
      normalMap: terrainPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'Sculpted_Valley_Terrain';
  group.add(terrainMesh);

  // ---------- 2. THREE LAYERED DISTANT RIDGED MOUNTAIN RANGES (Aerial Perspective!) ----------
  const buildLayeredMountainRange = (
    radius: number,
    baseHeight: number,
    amp1: number,
    amp2: number,
    colorLowHex: string,
    colorHighHex: string,
    phase: number,
    radialThickness: number,
  ) => {
    const rSegs = 128;
    const rings = 4;
    const positions: number[] = [];
    const cols: number[] = [];
    const indices: number[] = [];
    const cLow = new THREE.Color(colorLowHex);
    const cHigh = new THREE.Color(colorHighHex);
    const cMix = new THREE.Color();

    for (let ir = 0; ir <= rings; ir++) {
      const f = ir / rings; // 0 = inner base, 1 = back ridge peak
      for (let i = 0; i <= rSegs; i++) {
        const a = (i / rSegs) * Math.PI * 2;
        const r = radius - (1 - f) * radialThickness;
        const ridgeRaw =
          baseHeight +
          Math.sin(a * 5 + phase) * amp1 +
          Math.abs(Math.sin(a * 11 - phase * 1.6)) * amp2 +
          Math.cos(a * 19 + phase * 0.7) * (amp2 * 0.35);
        // Sculpt ridge cross-profile with rugged mid-slope shoulders
        const ridgeProfile = ir === 0 ? -12 : Math.pow(f, 0.78) * Math.max(22, ridgeRaw) + (fbm2(Math.cos(a) * 6, Math.sin(a) * 6) - 0.5) * 18 * f;
        const px = -175 + Math.cos(a) * r;
        const pz = -5 + Math.sin(a) * r;
        positions.push(px, ridgeProfile, pz);

        cMix.copy(cLow).lerp(cHigh, Math.min(1, f * 1.05));
        cols.push(cMix.r, cMix.g, cMix.b);
      }
    }
    const stride = rSegs + 1;
    for (let ir = 0; ir < rings; ir++) {
      for (let i = 0; i < rSegs; i++) {
        const a = ir * stride + i;
        const b = a + 1;
        const c = (ir + 1) * stride + i;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    track(geo);
    const mat = track(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);
  };

  // Positioned cleanly OUTSIDE the valley terrain rim with wide scenic atmospheric depth
  buildLayeredMountainRange(690, 56, 26, 20, '#2d4c2c', '#4a6b48', 0.3, 120);
  buildLayeredMountainRange(825, 96, 38, 28, '#466a78', '#688ea0', 1.9, 145);
  buildLayeredMountainRange(955, 138, 48, 34, '#6e94b2', '#9ab8d4', 3.4, 160);

  // ---------- 3. BOTANICAL VEGETATION TEXTURES & WIND MATERIALS ----------
  const palmBarkTex = track(createBarkTexture('palm', maxAniso));
  const broadleafBarkTex = track(createBarkTexture('broadleaf', maxAniso));
  const frondTex = track(createPalmFrondTexture(maxAniso));
  const leafClusterTex = track(createLeafClusterTexture('broadleaf', maxAniso));
  const pineClusterTex = track(createLeafClusterTexture('pine', maxAniso));
  const grassTuftTex = track(createGrassTuftTexture(maxAniso));

  const palmTrunkMat = track(
    new THREE.MeshStandardMaterial({ map: palmBarkTex, roughness: 0.92, metalness: 0 }),
  );
  const broadleafTrunkMat = track(
    new THREE.MeshStandardMaterial({ map: broadleafBarkTex, roughness: 0.94, metalness: 0 }),
  );

  const palmFrondMat = track(
    new THREE.MeshStandardMaterial({
      map: frondTex,
      alphaTest: 0.50,
      side: THREE.DoubleSide,
      roughness: 0.80,
      metalness: 0,
    }),
  );
  const broadleafMat = track(
    new THREE.MeshStandardMaterial({
      map: leafClusterTex,
      alphaTest: 0.48,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0,
    }),
  );
  const pineMat = track(
    new THREE.MeshStandardMaterial({
      map: pineClusterTex,
      alphaTest: 0.48,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0,
    }),
  );
  const grassTuftMat = track(
    new THREE.MeshStandardMaterial({
      map: grassTuftTex,
      alphaTest: 0.44,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0,
    }),
  );
  const rockMat = track(
    new THREE.MeshStandardMaterial({ color: '#787872', roughness: 0.92, metalness: 0.04, flatShading: false }),
  );
  const coconutMat = track(new THREE.MeshStandardMaterial({ color: '#4c381f', roughness: 0.82 }));

  if (preset.enableWindShader) {
    attachWindShader(palmFrondMat, windTime, 0.24, 0.30);
    attachWindShader(broadleafMat, windTime, 0.14, 0.22);
    attachWindShader(pineMat, windTime, 0.08, 0.18);
    attachWindShader(grassTuftMat, windTime, 0.18, 0.90);
  }

  // ---------- 4. COLLECT INSTANCES (Natural Grove Clustering!) ----------
  const dummy = new THREE.Object3D();
  const palmTrunkMats: THREE.Matrix4[] = [];
  const palmCoconutMats: THREE.Matrix4[] = [];
  const palmFrondMats: THREE.Matrix4[] = [];
  const oakTrunkMats: THREE.Matrix4[] = [];
  const oakCrownMats: THREE.Matrix4[] = [];
  const oakCrownColors: THREE.Color[] = [];
  const pineTrunkMats: THREE.Matrix4[] = [];
  const pineCrownMats: THREE.Matrix4[] = [];
  const pineCrownColors: THREE.Color[] = [];
  const bushMats: THREE.Matrix4[] = [];
  const bushColors: THREE.Color[] = [];
  const grassMats: THREE.Matrix4[] = [];
  const rockMats: THREE.Matrix4[] = [];
  const rockColors: THREE.Color[] = [];

  const oakPalette = [
    new THREE.Color('#b6c888'), // lush sunlit olive
    new THREE.Color('#95b270'),
    new THREE.Color('#c8d49c'),
    new THREE.Color('#7fa05e'),
    new THREE.Color('#bdb67c'), // warm sunlit foliage variation
  ];
  const pinePalette = [
    new THREE.Color('#7ea27a'),
    new THREE.Color('#688d68'),
    new THREE.Color('#94b48c'),
  ];
  const rockPalette = [
    new THREE.Color('#a8a69d'),
    new THREE.Color('#8d8b83'),
    new THREE.Color('#bab3a4'),
  ];

  // Trackside scenic tree groves (density responds to BAIXA/ALTA/ULTRA)
  const stepStride = Math.max(1, Math.round(2 / Math.max(0.45, preset.vegetationScale)));
  for (let i = 0; i < sampleCount; i += stepStride) {
    const sp = samples[i];
    for (const side of [-1, 1]) {
      const layers = preset.id === 'ultra' ? 2 : 1;
      for (let layer = 0; layer < layers; layer++) {
        const distOut = barrierHalfWidth + (layer === 0 ? 7.5 + rand() * 24 : 30 + rand() * 58);
        const tx = sp.x + sp.nx * side * distOut + (rand() - 0.5) * 9;
        const tz = sp.z + sp.nz * side * distOut + (rand() - 0.5) * 9;
        if (isPitOrGrandstandZone(tx, tz)) continue;
        if (minDistToTrack(tx, tz) < barrierHalfWidth + 6.5) continue;

        const baseY = getTerrainHeight(tx, tz);
        const pick = rand();

        if (pick > 0.62 && layer === 0) {
          // Detailed Tropical Palm (11 arched pinnate alpha-cutout fronds + coconut cluster!)
          const h = 8.4 + rand() * 5.2;
          const leanX = (rand() - 0.5) * 0.16;
          const leanZ = (rand() - 0.5) * 0.16;
          dummy.position.set(tx, baseY + h * 0.48, tz);
          dummy.rotation.set(leanX, rand() * Math.PI * 2, leanZ);
          dummy.scale.set(0.85, h / 8, 0.85);
          dummy.updateMatrix();
          palmTrunkMats.push(dummy.matrix.clone());

          const topX = tx + Math.sin(leanZ) * -h * 0.48;
          const topY = baseY + h - 0.25;
          const topZ = tz + Math.sin(leanX) * h * 0.48;

          dummy.position.set(topX, topY - 0.25, topZ);
          dummy.rotation.set(0, rand() * Math.PI, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          palmCoconutMats.push(dummy.matrix.clone());

          const baseAz = rand() * Math.PI * 2;
          const frondScale = 0.86 + rand() * 0.36;
          for (let f = 0; f < 10; f++) {
            const az = baseAz + (f / 10) * Math.PI * 2 + (rand() - 0.5) * 0.18;
            const droop = f < 4 ? -0.18 : f < 7 ? 0.14 : 0.42;
            dummy.position.set(topX, topY, topZ);
            dummy.rotation.set(0, az, 0);
            dummy.rotateX(droop);
            dummy.scale.set(frondScale, frondScale, frondScale);
            dummy.updateMatrix();
            palmFrondMats.push(dummy.matrix.clone());
          }
        } else if (pick > 0.26) {
          // Lush Broadleaf Valley Tree (bark trunk + lacy multi-card alpha-cutout canopy!)
          const h = 5.4 + rand() * 5.2;
          dummy.position.set(tx, baseY + h * 0.42, tz);
          dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
          dummy.scale.set(1.05, h / 7.2, 1.05);
          dummy.updateMatrix();
          oakTrunkMats.push(dummy.matrix.clone());

          const crownScale = (0.95 + rand() * 0.55) * (layer === 1 ? 1.2 : 1.0);
          const col = oakPalette[Math.floor(rand() * oakPalette.length)];
          for (let c = 0; c < 2; c++) {
            dummy.position.set(
              tx + (c === 0 ? 0 : (rand() - 0.5) * 2.2),
              baseY + h * (0.78 + c * 0.22),
              tz + (c === 0 ? 0 : (rand() - 0.5) * 2.2),
            );
            dummy.rotation.set(0, rand() * Math.PI * 2, 0);
            dummy.scale.set(crownScale * (c === 0 ? 1.0 : 0.78), crownScale * 0.92, crownScale * (c === 0 ? 1.0 : 0.78));
            dummy.updateMatrix();
            oakCrownMats.push(dummy.matrix.clone());
            oakCrownColors.push(col);
          }
        } else {
          // Tall Scenic Cypress / Pine (layered conifer needle boughs!)
          const h = 8.5 + rand() * 7.0;
          dummy.position.set(tx, baseY + h * 0.40, tz);
          dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          dummy.scale.set(0.95, h / 9.0, 0.95);
          dummy.updateMatrix();
          pineTrunkMats.push(dummy.matrix.clone());

          const pCol = pinePalette[Math.floor(rand() * pinePalette.length)];
          for (let tier = 0; tier < 3; tier++) {
            const tf = tier / 2;
            const sc = (1.0 - tf * 0.42) * (0.95 + rand() * 0.25);
            dummy.position.set(tx, baseY + h * (0.38 + tf * 0.36), tz);
            dummy.rotation.set(0, rand() * Math.PI * 2, 0);
            dummy.scale.set(sc * 0.85, sc * 0.95, sc * 0.85);
            dummy.updateMatrix();
            pineCrownMats.push(dummy.matrix.clone());
            pineCrownColors.push(pCol);
          }
        }
      }
    }
  }

  // Roadside low dense shrubs, tall grass tufts & natural boulders along embankments
  const bushStride = preset.id === 'low' ? 3 : 1;
  for (let i = 0; i < sampleCount; i += bushStride) {
    const sp = samples[i];
    for (const side of [-1, 1]) {
      if (rand() > 0.45) {
        const dBush = barrierHalfWidth + 2.2 + rand() * 8.5;
        const bx = sp.x + sp.nx * side * dBush;
        const bz = sp.z + sp.nz * side * dBush;
        if (!isPitOrGrandstandZone(bx, bz) && minDistToTrack(bx, bz) >= barrierHalfWidth + 1.8) {
          const by = getTerrainHeight(bx, bz);
          const bs = 0.42 + rand() * 0.46;
          dummy.position.set(bx, by + bs * 1.1, bz);
          dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          dummy.scale.set(bs * 1.25, bs * 0.85, bs * 1.25);
          dummy.updateMatrix();
          bushMats.push(dummy.matrix.clone());
          bushColors.push(oakPalette[Math.floor(rand() * oakPalette.length)]);
        }
      }

      if (preset.enableGrassBlades && rand() > 0.28) {
        const dGrass = barrierHalfWidth + 0.9 + rand() * 9.0;
        const gx = sp.x + sp.nx * side * dGrass;
        const gz = sp.z + sp.nz * side * dGrass;
        if (!isPitOrGrandstandZone(gx, gz) && minDistToTrack(gx, gz) >= barrierHalfWidth + 0.6) {
          const gy = getTerrainHeight(gx, gz);
          const gs = 0.72 + rand() * 0.75;
          dummy.position.set(gx, gy, gz);
          dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          dummy.scale.set(gs, gs * (0.8 + rand() * 0.45), gs);
          dummy.updateMatrix();
          grassMats.push(dummy.matrix.clone());
        }
      }

      if (i % 5 === 0 && rand() > 0.55) {
        const dRock = barrierHalfWidth + 4.8 + rand() * 18.0;
        const rx = sp.x + sp.nx * side * dRock;
        const rz = sp.z + sp.nz * side * dRock;
        if (!isPitOrGrandstandZone(rx, rz) && minDistToTrack(rx, rz) >= barrierHalfWidth + 3.8) {
          const ry = getTerrainHeight(rx, rz);
          const rs = 0.8 + rand() * 1.9;
          dummy.position.set(rx, ry + rs * 0.28, rz);
          dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
          dummy.scale.set(rs * 1.25, rs * 0.72, rs * 0.95);
          dummy.updateMatrix();
          rockMats.push(dummy.matrix.clone());
          rockColors.push(rockPalette[Math.floor(rand() * rockPalette.length)]);
        }
      }
    }
  }

  // Build & attach InstancedMeshes with proper computeBoundingSphere
  const addInst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    mats: THREE.Matrix4[],
    cols?: THREE.Color[],
    castShadow = false,
  ) => {
    if (mats.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    for (let i = 0; i < mats.length; i++) {
      inst.setMatrixAt(i, mats[i]);
      if (cols && cols[i]) inst.setColorAt(i, cols[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (cols && inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = castShadow && !isSoftwareGl && preset.enableShadows;
    inst.receiveShadow = true;
    group.add(inst);
  };

  const palmTrunkGeo = track(new THREE.CylinderGeometry(0.15, 0.32, 8.2, 8));
  const palmCoconutGeo = track(new THREE.DodecahedronGeometry(0.32, 0));
  const frondGeo = track(createArchedFrondCard());

  const oakTrunkGeo = track(new THREE.CylinderGeometry(0.18, 0.38, 7.2, 8));
  const crownGeo = track(createMultiCardCrownGeo(3.6));
  const pineCrownGeo = track(createMultiCardCrownGeo(3.2));
  const grassGeo = track(createGrassTuftGeo());
  const rockGeo = track(new THREE.DodecahedronGeometry(1.15, 1));
  const rp = rockGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < rp.count; i++) {
    const n = 1 + 0.16 * Math.sin(rp.getX(i) * 3.1 + rp.getZ(i) * 2.4);
    rp.setXYZ(i, rp.getX(i) * n, rp.getY(i) * 0.78, rp.getZ(i) * n);
  }
  rockGeo.computeVertexNormals();

  addInst(palmTrunkGeo, palmTrunkMat, palmTrunkMats, undefined, true);
  addInst(palmCoconutGeo, coconutMat, palmCoconutMats);
  addInst(frondGeo, palmFrondMat, palmFrondMats, undefined, true);
  addInst(oakTrunkGeo, broadleafTrunkMat, oakTrunkMats, undefined, true);
  addInst(crownGeo, broadleafMat, oakCrownMats, oakCrownColors, true);
  addInst(oakTrunkGeo, broadleafTrunkMat, pineTrunkMats, undefined, true);
  addInst(pineCrownGeo, pineMat, pineCrownMats, pineCrownColors, true);
  addInst(crownGeo, broadleafMat, bushMats, bushColors);
  addInst(grassGeo, grassTuftMat, grassMats);
  addInst(rockGeo, rockMat, rockMats, rockColors, true);

  return {
    group,
    getTerrainHeight,
    updateWind: (timeSec: number) => {
      windTime.value = timeSec;
    },
    dispose: () => {
      parentGroup.remove(group);
      disposables.forEach((d) => d.dispose());
    },
  };
}
