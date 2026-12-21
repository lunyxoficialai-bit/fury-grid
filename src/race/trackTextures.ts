import * as THREE from 'three';

/**
 * Deterministic PRNG so procedural PBR textures are crisp, repeatable,
 * and completely zero-dependency (no external HTTP / 404 risk).
 */
function makeRand(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * Converts a grayscale height canvas into a tangent-space normal map DataTexture
 * in linear color space for authentic PBR micro-relief under grazing sunlight.
 */
function buildNormalMapFromHeight(
  heightData: Float32Array,
  size: number,
  strength: number,
  wrapS: THREE.Wrapping,
  wrapT: THREE.Wrapping,
  aniso: number,
): THREE.DataTexture {
  const out = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number): number => {
    const cx = wrapS === THREE.RepeatWrapping ? ((x % size) + size) % size : Math.max(0, Math.min(size - 1, x));
    const cy = wrapT === THREE.RepeatWrapping ? ((y % size) + size) % size : Math.max(0, Math.min(size - 1, y));
    return heightData[cy * size + cx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const i = (y * size + x) * 4;
      out[i] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

export interface PbrTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

/**
 * High-fidelity weathered highway/circuit asphalt PBR texture set:
 * aggregate stone grain, tonal patching, cracks & tar seals, tire rubber tracks,
 * braking skid marks, dust accumulation at shoulders, and chipped painted lines.
 */
export function createAsphaltPbrSet(maxAniso: number, size = 1024): PbrTextureSet {
  const rand = makeRand(91421);
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const height = new Float32Array(size * size);

  // Realistic dark motorsport asphalt base (rich charcoal, never pale concrete!)
  ctx.fillStyle = '#282d35';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(206, 206, 206)';
  rctx.fillRect(0, 0, size, size);

  // Soft low-frequency bituminous patches & weathering mottling (no harsh rectangles)
  for (let i = 0; i < 48; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 60 + rand() * 170;
    const darker = rand() > 0.42;
    const a = 0.05 + rand() * 0.10;
    const g = ctx.createRadialGradient(px, py, 8, px, py, rad);
    g.addColorStop(0, darker ? `rgba(14,16,21,${a})` : `rgba(68,74,84,${a * 0.85})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

    const rg = rctx.createRadialGradient(px, py, 8, px, py, rad);
    rg.addColorStop(0, darker ? `rgba(155,155,155,${a * 2.1})` : `rgba(232,232,232,${a * 1.3})`);
    rg.addColorStop(1, 'rgba(206,206,206,0)');
    rctx.fillStyle = rg;
    rctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }

  // Subtle asphalt repair patch seams
  for (let i = 0; i < 10; i++) {
    const px = 80 + rand() * (size - 240);
    const py = rand() * size;
    const pw = 55 + rand() * 110;
    const ph = 70 + rand() * 160;
    ctx.fillStyle = `rgba(20, 23, 28, ${0.12 + rand() * 0.08})`;
    ctx.fillRect(px, py, pw, ph);
    rctx.fillStyle = 'rgba(160, 160, 160, 0.28)';
    rctx.fillRect(px, py, pw, ph);
  }

  // Fine tar-sealed hairline cracks
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  rctx.lineCap = 'round';
  for (let c = 0; c < 10; c++) {
    let cx = 90 + rand() * (size - 180);
    let cy = rand() * size;
    const steps = 8 + Math.floor(rand() * 12);
    ctx.strokeStyle = 'rgba(12, 13, 16, 0.42)';
    ctx.lineWidth = 1.2 + rand() * 1.2;
    rctx.strokeStyle = 'rgba(115, 115, 115, 0.55)';
    rctx.lineWidth = ctx.lineWidth + 1.0;

    ctx.beginPath();
    rctx.beginPath();
    ctx.moveTo(cx, cy);
    rctx.moveTo(cx, cy);
    for (let s = 0; s < steps; s++) {
      cx += (rand() - 0.5) * 26;
      cy = (cy + 16 + rand() * 22) % size;
      if (s > 0 && cy < 40) {
        ctx.moveTo(cx, cy);
        rctx.moveTo(cx, cy);
      } else {
        ctx.lineTo(cx, cy);
        rctx.lineTo(cx, cy);
      }
    }
    ctx.stroke();
    rctx.stroke();
  }

  // Soft mineral aggregate grain (pure albedo nuance + gentle smoothed micro-relief!)
  const stoneCount = size === 1024 ? 38000 : 14000;
  for (let i = 0; i < stoneCount; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const tone = rand();
    const shade = tone > 0.88 ? 82 + Math.floor(rand() * 26) : 26 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade + 5}, 0.14)`;
    const sz = rand() > 0.55 ? 2 : 1;
    ctx.fillRect(x, y, sz, sz);
    height[y * size + x] = 0.48 + (tone - 0.5) * 0.16;
  }

  // Smooth box-blur pass on heightfield so normals catch sunlight smoothly (zero sandpaper noise!)
  const blurred = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const ym = ((y - 1) + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = ((x - 1) + size) % size;
      const xp = (x + 1) % size;
      blurred[y * size + x] =
        (height[y * size + x] * 2 +
          height[ym * size + x] +
          height[yp * size + x] +
          height[y * size + xm] +
          height[y * size + xp]) /
        6;
    }
  }

  // Darkened polished rubber tire-wear racing lanes
  const drawTireTrack = (cx: number, halfW: number, darkAlpha: number, roughVal: number) => {
    const g = ctx.createLinearGradient(cx - halfW, 0, cx + halfW, 0);
    g.addColorStop(0, 'rgba(12,14,18,0)');
    g.addColorStop(0.5, `rgba(12,14,18,${darkAlpha})`);
    g.addColorStop(1, 'rgba(12,14,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - halfW, 0, halfW * 2, size);

    const rg = rctx.createLinearGradient(cx - halfW, 0, cx + halfW, 0);
    rg.addColorStop(0, `rgba(${roughVal},${roughVal},${roughVal},0)`);
    rg.addColorStop(0.5, `rgba(${roughVal},${roughVal},${roughVal},0.58)`);
    rg.addColorStop(1, `rgba(${roughVal},${roughVal},${roughVal},0)`);
    rctx.fillStyle = rg;
    rctx.fillRect(cx - halfW, 0, halfW * 2, size);
  };
  drawTireTrack(size * 0.19, size * 0.085, 0.44, 122);
  drawTireTrack(size * 0.34, size * 0.085, 0.38, 130);
  drawTireTrack(size * 0.66, size * 0.085, 0.38, 130);
  drawTireTrack(size * 0.81, size * 0.085, 0.44, 122);

  // Subtle heavy braking skid ribbons
  ctx.lineWidth = 5;
  for (let i = 0; i < 6; i++) {
    const bx = size * (0.18 + rand() * 0.64);
    const by = rand() * size;
    const len = 95 + rand() * 190;
    const drift = (rand() - 0.5) * 14;
    const grad = ctx.createLinearGradient(bx, by, bx + drift, by + len);
    grad.addColorStop(0, 'rgba(8,9,12,0)');
    grad.addColorStop(0.3, 'rgba(8,9,12,0.34)');
    grad.addColorStop(0.8, 'rgba(8,9,12,0.28)');
    grad.addColorStop(1, 'rgba(8,9,12,0)');
    ctx.strokeStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + drift, by + len);
    ctx.stroke();
  }

  // Earthy sand/dust drift creeping onto road edges
  const dustLeft = ctx.createLinearGradient(0, 0, size * 0.075, 0);
  dustLeft.addColorStop(0, 'rgba(116,100,72,0.58)');
  dustLeft.addColorStop(0.55, 'rgba(98,86,62,0.16)');
  dustLeft.addColorStop(1, 'rgba(98,86,62,0)');
  ctx.fillStyle = dustLeft;
  ctx.fillRect(0, 0, size * 0.075, size);

  const dustRight = ctx.createLinearGradient(size * 0.925, 0, size, 0);
  dustRight.addColorStop(0, 'rgba(98,86,62,0)');
  dustRight.addColorStop(0.45, 'rgba(98,86,62,0.16)');
  dustRight.addColorStop(1, 'rgba(116,100,72,0.58)');
  ctx.fillStyle = dustRight;
  ctx.fillRect(size * 0.925, 0, size * 0.075, size);

  // Outer white lines & double yellow centerlines with subtle paint wear
  const paintLine = (x: number, w: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, 0, w, size);
    rctx.fillStyle = 'rgba(188,188,188,0.48)';
    rctx.fillRect(x, 0, w, size);
    for (let k = 0; k < Math.floor(w * 20); k++) {
      const cx = x + rand() * w;
      const cy = rand() * size;
      ctx.fillStyle = 'rgba(40,45,53,0.34)';
      ctx.fillRect(cx, cy, 1 + rand() * 2, 2 + rand() * 5);
    }
  };
  paintLine(size * 0.044, size * 0.017, 'rgba(232, 236, 240, 0.88)');
  paintLine(size * 0.939, size * 0.017, 'rgba(232, 236, 240, 0.88)');
  paintLine(size * 0.4845, size * 0.0115, 'rgba(226, 182, 52, 0.92)');
  paintLine(size * 0.504, size * 0.0115, 'rgba(226, 182, 52, 0.92)');

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

  const normalMap = buildNormalMapFromHeight(
    blurred,
    size,
    0.45,
    THREE.ClampToEdgeWrapping,
    THREE.RepeatWrapping,
    maxAniso,
  );

  return { map, normalMap, roughnessMap };
}

/**
 * Rich, silky meadow/forest terrain texture with soft organic clover/grass/earth patches
 * and gentle low-frequency normal relief (zero TV-static aliasing on distant hills!).
 */
export function createTerrainPbrSet(maxAniso: number): { map: THREE.CanvasTexture; normalMap: THREE.DataTexture } {
  const size = 512;
  const rand = makeRand(3311);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const height = new Float32Array(size * size);
  height.fill(0.5);

  ctx.fillStyle = '#3b5824';
  ctx.fillRect(0, 0, size, size);

  // Soft painterly organic foliage & earth patches
  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 68;
    const pick = rand();
    const col =
      pick > 0.65
        ? 'rgba(92, 120, 44, 0.22)'
        : pick > 0.28
          ? 'rgba(34, 58, 20, 0.28)'
          : 'rgba(102, 86, 48, 0.14)';
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    // Subtle smooth mound height variation
    const ri = Math.ceil(r * 0.6);
    const amp = (pick - 0.5) * 0.08;
    for (let dy = -ri; dy <= ri; dy += 4) {
      const py = ((Math.floor(y) + dy) % size + size) % size;
      for (let dx = -ri; dx <= ri; dx += 4) {
        const px = ((Math.floor(x) + dx) % size + size) % size;
        const f = 1 - Math.hypot(dx, dy) / ri;
        if (f > 0) height[py * size + px] += amp * f;
      }
    }
  }

  // Fine soft grass tufts (albedo only — never spiked into normal map!)
  for (let i = 0; i < 8500; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const pick = rand();
    ctx.fillStyle =
      pick > 0.72
        ? 'rgba(116, 138, 56, 0.18)'
        : pick > 0.35
          ? 'rgba(36, 62, 20, 0.20)'
          : 'rgba(94, 78, 44, 0.14)';
    ctx.fillRect(x, y, 2, 3);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(28, 28);
  map.anisotropy = maxAniso;

  const normalMap = buildNormalMapFromHeight(
    height,
    size,
    0.26,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
    maxAniso,
  );
  normalMap.repeat.set(28, 28);

  return { map, normalMap };
}

/**
 * Smooth warm gravel / dry earth shoulder PBR texture bordering the asphalt.
 */
export function createShoulderPbrSet(maxAniso: number): { map: THREE.CanvasTexture; normalMap: THREE.DataTexture } {
  const size = 256;
  const rand = makeRand(8129);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const height = new Float32Array(size * size);
  height.fill(0.5);

  ctx.fillStyle = '#736449';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 34;
    const dark = rand() > 0.5;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, dark ? 'rgba(68,58,40,0.28)' : 'rgba(146,128,96,0.24)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const v = 86 + Math.floor(rand() * 68);
    ctx.fillStyle = `rgba(${v + 12}, ${v}, ${v - 20}, 0.25)`;
    ctx.fillRect(x, y, 2, 2);
    height[y * size + x] = 0.44 + rand() * 0.14;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const normalMap = buildNormalMapFromHeight(
    height,
    size,
    0.45,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
    maxAniso,
  );
  return { map, normalMap };
}

/**
 * Detailed corrugated W-beam steel highway guardrail texture + normal map.
 */
export function createGuardrailTextures(maxAniso: number): { map: THREE.CanvasTexture; normalMap: THREE.DataTexture } {
  const size = 256;
  const rand = makeRand(5521);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    // W-beam corrugation cross-section profile
    const wave = Math.sin(ny * Math.PI * 3.0) * 0.5 + 0.5;
    const base = Math.round(145 + wave * 68);
    ctx.fillStyle = `rgb(${base}, ${base + 4}, ${base + 8})`;
    ctx.fillRect(0, y, size, 1);
    for (let x = 0; x < size; x++) {
      height[y * size + x] = wave;
    }
  }

  // Galvanized steel speckle & weathering streaks
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(65,58,48,0.10)';
    ctx.fillRect(x, y, 2 + rand() * 8, 1);
  }
  // Bolt heads & seam overlap lines
  ctx.fillStyle = '#525a66';
  ctx.fillRect(size * 0.5 - 2, 0, 4, size);
  for (const bx of [size * 0.14, size * 0.5, size * 0.86]) {
    for (const by of [size * 0.34, size * 0.66]) {
      ctx.fillStyle = '#3f4650';
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAniso;

  const normalMap = buildNormalMapFromHeight(
    height,
    size,
    3.6,
    THREE.RepeatWrapping,
    THREE.ClampToEdgeWrapping,
    maxAniso,
  );
  return { map, normalMap };
}

/**
 * Bark texture with vertical furrows & palm horizontal growth rings.
 */
export function createBarkTexture(kind: 'palm' | 'broadleaf', maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const rand = makeRand(kind === 'palm' ? 6601 : 6609);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'palm') {
    ctx.fillStyle = '#6f5b46';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 10) {
      const dark = rand() * 0.35;
      ctx.fillStyle = `rgba(38,28,18,${0.25 + dark})`;
      ctx.fillRect(0, y, size, 3 + rand() * 2);
      ctx.fillStyle = 'rgba(155,134,104,0.18)';
      ctx.fillRect(0, y + 4, size, 2);
    }
  } else {
    ctx.fillStyle = '#4f3f2f';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 160; i++) {
      const x = rand() * size;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(30,22,15,0.45)' : 'rgba(102,84,62,0.28)';
      ctx.fillRect(x, 0, 2 + rand() * 5, size);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

/**
 * Alpha-cutout pinnate tropical palm frond texture:
 * central woody rachis + ~34 curved individual leaflets (NEVER a flat green paddle!).
 */
export function createPalmFrondTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const rand = makeRand(2107);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Central stem (rachis) along vertical axis (y=0 base -> y=h tip)
  const stemGrad = ctx.createLinearGradient(0, 0, 0, h);
  stemGrad.addColorStop(0, '#6e6a32');
  stemGrad.addColorStop(0.5, '#59782e');
  stemGrad.addColorStop(1, '#4b7328');
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(w / 2, h);
  ctx.lineTo(w / 2, 14);
  ctx.stroke();

  // Individual feathered pinnate leaflets radiating outward along both sides
  const pairs = 28;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1); // 0 = base (bottom), 1 = tip (top)
    const sy = h - 18 - t * (h - 40);
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const len = 28 + envelope * 94 + (rand() - 0.5) * 10;
    const width = 7 + envelope * 5;

    for (const side of [-1, 1]) {
      const tipX = w / 2 + side * len;
      const tipY = sy - 22 - t * 24 + (rand() - 0.5) * 14;
      const g = ctx.createLinearGradient(w / 2, sy, tipX, tipY);
      const hue = 96 + Math.floor(rand() * 20);
      g.addColorStop(0, `hsl(${hue}, 44%, ${24 + rand() * 8}%)`);
      g.addColorStop(0.7, `hsl(${hue - 4}, 48%, ${31 + rand() * 10}%)`);
      g.addColorStop(1, `hsl(${hue - 10}, 42%, ${26 + rand() * 12}%)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(w / 2, sy - width * 0.45);
      ctx.quadraticCurveTo(w / 2 + side * len * 0.55, sy - 20, tipX, tipY);
      ctx.quadraticCurveTo(w / 2 + side * len * 0.52, sy + width * 0.55 - 8, w / 2, sy + width * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Alpha-cutout lush broadleaf foliage cluster texture with dozens of individual painted leaves,
 * sunlit upper crown tips, and darker inner twigs for photoreal lacy tree canopies.
 */
export function createLeafClusterTexture(variant: 'broadleaf' | 'pine', maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const rand = makeRand(variant === 'broadleaf' ? 4019 : 4073);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  if (variant === 'pine') {
    // Tiered conifer needle boughs
    for (let i = 0; i < 65; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * 88;
      const cx = size / 2 + Math.cos(ang) * dist;
      const cy = size / 2 + Math.sin(ang) * dist * 0.92;
      const shade = 20 + Math.floor((1 - cy / size) * 20 + rand() * 10);
      ctx.fillStyle = `hsl(${108 + Math.floor(rand() * 18)}, 36%, ${shade}%)`;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang + (rand() - 0.5) * 0.5);
      ctx.beginPath();
      ctx.ellipse(0, 0, 22 + rand() * 16, 6 + rand() * 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Inner dark twigs for depth
    ctx.strokeStyle = 'rgba(54,42,28,0.65)';
    ctx.lineWidth = 3;
    for (let b = 0; b < 7; b++) {
      const ang = (b / 7) * Math.PI * 2 + rand() * 0.4;
      ctx.beginPath();
      ctx.moveTo(size / 2, size / 2);
      ctx.lineTo(size / 2 + Math.cos(ang) * 78, size / 2 + Math.sin(ang) * 78);
      ctx.stroke();
    }
    // ~140 overlapping individual rounded botanical leaves
    for (let i = 0; i < 140; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.62) * 100;
      const cx = size / 2 + Math.cos(ang) * dist;
      const cy = size / 2 + Math.sin(ang) * dist;
      const topLight = 1 - cy / size; // brighter on top where sun hits
      const h = 72 + Math.floor(rand() * 34); // golden-olive to rich forest emerald
      const s = 34 + Math.floor(rand() * 20);
      const l = Math.round(22 + topLight * 20 + rand() * 10);
      ctx.fillStyle = `hsl(${h}, ${s}%, ${l}%)`;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rand() * Math.PI * 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, 12 + rand() * 10, 6.5 + rand() * 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Tall wild grass & shrub blade tuft alpha-cutout card.
 */
export function createGrassTuftTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const rand = makeRand(7331);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 38; i++) {
    const bx = 16 + rand() * (size - 32);
    const bh = 95 + rand() * 140;
    const bend = (rand() - 0.5) * 65;
    const bw = 6 + rand() * 6;
    const g = ctx.createLinearGradient(bx, size, bx + bend, size - bh);
    g.addColorStop(0, '#2a3d18');
    g.addColorStop(0.55, `hsl(${82 + rand() * 20}, 42%, ${32 + rand() * 10}%)`);
    g.addColorStop(1, `hsl(${68 + rand() * 18}, 48%, ${46 + rand() * 10}%)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx - bw * 0.5, size);
    ctx.quadraticCurveTo(bx + bend * 0.35, size - bh * 0.55, bx + bend, size - bh);
    ctx.quadraticCurveTo(bx + bend * 0.5, size - bh * 0.45, bx + bw * 0.5, size);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

/**
 * Original fictional FURY GRID trackside billboard texture.
 */
export function createSponsorBillboardTexture(
  headline: string,
  tagline: string,
  bgHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);

  // Diagonal motorsport stripe motif
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(140, 0);
  ctx.lineTo(80, 160);
  ctx.lineTo(0, 160);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(0, 146, 512, 14);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(headline, 286, 66);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(tagline, 286, 114);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp white/dark braking distance marker board ("200", "100", "50").
 */
export function createDistanceBoardTexture(metersLabel: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 236, 172);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 92px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(metersLabel, 128, 92);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = '#dc2626';
  ctx.fillText('METROS', 128, 148);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
