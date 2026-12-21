import * as THREE from 'three';

const SILVER_BASE = '#aeb8c4';
const SILVER_LIGHT = '#c4cdd8';
const SILVER_SHADOW = '#8e99a7';
const ROYAL_BLUE = '#0e338c';
const ROYAL_BLUE_MID = '#1642ad';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor = true,
  repeat = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the iconic R34 silver-and-blue diagonal side stripe livery.
 * Always drawn with u=0 at the REAR bumper and u=1 at the FRONT bumper.
 * Callers map the left side (+X) with u = 1 - (z - zMin)/zSpan? Wait:
 * When viewing Left side (+X) from outside (+X looking at 0):
 *   - Screen RIGHT is -Z (REAR)
 *   - Screen LEFT is +Z (FRONT)
 * Therefore, to have text read normally Left-to-Right when viewed from outside:
 *   - On Left side (+X): canvas x=0 (left) is FRONT (+Z), canvas x=w (right) is REAR (-Z).
 *   - On Right side (-X): canvas x=0 (left) is REAR (-Z), canvas x=w (right) is FRONT (+Z).
 */
export function createSideLiveryTexture(side: 'left' | 'right', maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 1024;
  const [canvas, ctx] = createCanvas(w, h);

  // Metallic vertical panel sheen gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, SILVER_LIGHT);
  grad.addColorStop(0.28, '#bcc5d0');
  grad.addColorStop(0.55, SILVER_BASE);
  grad.addColorStop(0.85, '#99a4b3');
  grad.addColorStop(1.0, SILVER_SHADOW);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // We draw stripes in canonical space where u=0 is REAR and u=1 is FRONT.
  // For 'left' side, visually front is on screen LEFT, so flip horizontally for stripes,
  // and keep decals un-flipped so text always reads Left-to-Right!
  const px = (u: number) => (side === 'left' ? (1 - u) * w : u * w);
  const py = (v: number) => (1 - v) * h;

  const drawPoly = (pts: Array<[number, number]>, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    pts.forEach(([u, v], i) => {
      if (i === 0) ctx.moveTo(px(u), py(v));
      else ctx.lineTo(px(u), py(v));
    });
    ctx.closePath();
    ctx.fill();
  };

  // Lower rocker royal-blue base sweep rising from front skirt toward rear quarter & taillights
  drawPoly(
    [
      [0.0, 0.0],
      [0.77, 0.0],
      [0.77, 0.068],
      [0.36, 0.25],
      [0.0, 0.5],
    ],
    ROYAL_BLUE,
  );

  // Middle diagonal rising band (signature twin-stripe split across door)
  drawPoly(
    [
      [0.0, 0.48],
      [0.75, 0.085],
      [0.75, 0.148],
      [0.0, 0.6],
    ],
    ROYAL_BLUE_MID,
  );

  // Upper rear quarter aggressive wedge slash
  drawPoly(
    [
      [0.0, 0.64],
      [0.19, 0.52],
      [0.0, 0.42],
    ],
    ROYAL_BLUE,
  );

  // Front lower bumper corner diagonal blue stripes
  for (let i = 0; i < 6; i++) {
    const startU = 0.87 + i * 0.021;
    drawPoly(
      [
        [startU, 0.0],
        [startU + 0.011, 0.0],
        [startU + 0.032, 0.092],
        [startU + 0.021, 0.092],
      ],
      ROYAL_BLUE,
    );
  }

  // Silver diagonal slash cutouts along the side (matching the iconic staggered speed pattern)
  const slashCount = 11;
  for (let i = 0; i < slashCount; i++) {
    const baseU = 0.018 + i * 0.068;
    const widthU = i < 4 ? 0.022 : 0.015;
    drawPoly(
      [
        [baseU, 0.66 - i * 0.044],
        [baseU + widthU, 0.66 - i * 0.044],
        [baseU + widthU + 0.095, 0.0],
        [baseU + 0.095, 0.0],
      ],
      SILVER_BASE,
    );
  }

  // Crisp secondary silver split bar separating lower rocker & upper spear
  drawPoly(
    [
      [0.0, 0.425],
      [0.78, 0.064],
      [0.78, 0.088],
      [0.0, 0.485],
    ],
    '#b8c2cf',
  );

  // Sharp door & fender panel seams for realistic coachwork
  ctx.strokeStyle = 'rgba(28, 34, 44, 0.52)';
  ctx.lineWidth = 3.5;
  [0.365, 0.65].forEach((su) => {
    ctx.beginPath();
    ctx.moveTo(px(su), py(0.08));
    ctx.lineTo(px(su), py(0.61));
    ctx.stroke();
  });

  // Subtle horizontal belt shoulder highlight crease
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px(0.03), py(0.55));
  ctx.lineTo(px(0.95), py(0.52));
  ctx.stroke();

  // NX & HKS decals on front bumper cheek — drawn upright & un-mirrored!
  ctx.save();
  ctx.translate(px(0.918), py(0.285));
  ctx.strokeStyle = ROYAL_BLUE;
  ctx.fillStyle = ROYAL_BLUE;
  ctx.lineWidth = 5;
  ctx.strokeRect(-48, -32, 96, 54);
  ctx.font = 'italic 900 44px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NX', 0, -4);
  ctx.restore();

  ctx.save();
  ctx.translate(px(0.918), py(0.185));
  ctx.fillStyle = ROYAL_BLUE_MID;
  ctx.font = 'italic 800 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HKS', 0, 0);
  ctx.restore();

  // Red GT fender emblem badge just behind front arch
  ctx.save();
  ctx.translate(px(0.688), py(0.22));
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(-13, -12, 26, 24);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = '700 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GT', 0, 1);
  ctx.restore();

  return finalizeTexture(canvas, maxAnisotropy, true, false);
}

/**
 * Generates hood twin blue racing stripes + stacked sponsor decal column on car left (+X).
 * u = 0 is right side (-X), u = 1 is left side (+X).
 * v = 0 is front nose (+Z), v = 1 is windshield cowl.
 */
export function createHoodLiveryTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const [canvas, ctx] = createCanvas(w, h);

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, '#a4aebc');
  grad.addColorStop(0.5, '#c8d1dc');
  grad.addColorStop(1.0, '#a4aebc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Twin parallel royal-blue racing stripes down the center
  ctx.fillStyle = ROYAL_BLUE;
  ctx.fillRect(w * 0.305, 0, w * 0.125, h);
  ctx.fillRect(w * 0.57, 0, w * 0.125, h);

  // Stacked blue sponsor decal column on driver/left hood side (+X => u > 0.72)
  // Note: CanvasTexture flipY = true maps canvas y=0 (top) to UV v=1 (cowl) and canvas y=h to v=0 (nose)
  const sponsors = ['MOTUL', 'EIBACH', 'BREMBO', 'GReddy', 'APEXi', 'TOYO', 'NOS', 'HKS', 'sparco'];
  ctx.fillStyle = '#0a2978';
  ctx.textAlign = 'center';
  sponsors.forEach((label, idx) => {
    const y = h * (0.14 + idx * 0.088);
    ctx.save();
    ctx.translate(w * 0.82, y);
    ctx.font =
      idx % 2 === 0
        ? 'italic 900 38px "Chakra Petch", sans-serif'
        : 'italic 800 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(label, 0, 0);
    ctx.fillRect(-66, 11, 132, 4.5);
    ctx.restore();
  });

  // Two dark metallic hood pins near front corners
  [0.24, 0.76].forEach((ux) => {
    ctx.fillStyle = '#1e2530';
    ctx.beginPath();
    ctx.arc(w * ux, h * 0.86, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d1d9e3';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  });

  // Hood shut lines
  ctx.strokeStyle = 'rgba(26, 32, 42, 0.45)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.09, h);
  ctx.lineTo(w * 0.12, 0);
  ctx.moveTo(w * 0.91, h);
  ctx.lineTo(w * 0.88, 0);
  ctx.stroke();

  return finalizeTexture(canvas, maxAnisotropy, true, false);
}

/**
 * Generates front bumper bridge texture with twin stripes and TURBONETICS crest.
 */
export function createFrontBumperBridgeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const [canvas, ctx] = createCanvas(w, h);
  ctx.fillStyle = SILVER_BASE;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = ROYAL_BLUE_MID;
  ctx.fillRect(w * 0.305, 0, w * 0.125, h);
  ctx.fillRect(w * 0.57, 0, w * 0.125, h);

  ctx.fillStyle = '#e5eefc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 800 32px "Chakra Petch", sans-serif';
  ctx.fillText('TURBONETICS', w * 0.5, h * 0.52);

  return finalizeTexture(canvas, maxAnisotropy, true, false);
}

/**
 * Generates front lower lip texture with twin stripes and MoTeC decal.
 */
export function createFrontLipTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 192;
  const [canvas, ctx] = createCanvas(w, h);
  ctx.fillStyle = SILVER_BASE;
  ctx.fillRect(0, 0, w, h);

  // Twin stripes aligning with hood & bumper
  ctx.fillStyle = ROYAL_BLUE_MID;
  ctx.fillRect(w * 0.38, 0, w * 0.072, h);
  ctx.fillRect(w * 0.548, 0, w * 0.072, h);

  // Outer corner diagonal blue slashes
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(w * (0.04 + i * 0.032), h);
    ctx.lineTo(w * (0.056 + i * 0.032), h);
    ctx.lineTo(w * (0.08 + i * 0.032), 0);
    ctx.lineTo(w * (0.064 + i * 0.032), 0);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * (0.96 - i * 0.032), h);
    ctx.lineTo(w * (0.944 - i * 0.032), h);
    ctx.lineTo(w * (0.92 - i * 0.032), 0);
    ctx.lineTo(w * (0.936 - i * 0.032), 0);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = ROYAL_BLUE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 64px "Chakra Petch", sans-serif';
  ctx.fillText('MoTeC', w * 0.5, h * 0.54);

  return finalizeTexture(canvas, maxAnisotropy, true, false);
}

/**
 * Generates GT-R red & silver upper grille emblem badge.
 */
export function createGtrBadgeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 160;
  const [canvas, ctx] = createCanvas(w, h);

  ctx.fillStyle = '#11151b';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '800 62px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GT', w * 0.5, 62);

  ctx.fillStyle = '#dc2626';
  ctx.font = 'italic 900 94px "Chakra Petch", sans-serif';
  ctx.fillText('R', w * 0.52, 144);

  return finalizeTexture(canvas, maxAnisotropy, true, false);
}

/**
 * Generates rear license plate texture.
 */
export function createRearPlateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = createCanvas(w, h);

  ctx.fillStyle = '#e6eaf0';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#8b95a5';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#1b212b';
  ctx.textAlign = 'center';
  ctx.font = 'italic 900 72px "Chakra Petch", sans-serif';
  ctx.fillText('SKYLINE', w * 0.5, 114);
  ctx.fillStyle = '#1540a3';
  ctx.font = 'italic 700 48px "Chakra Petch", sans-serif';
  ctx.fillText('R34 GT-R', w * 0.5, 184);

  return finalizeTexture(canvas, maxAnisotropy, true, false);
}

export function createToyoDecalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 160;
  const [canvas, ctx] = createCanvas(w, h);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = ROYAL_BLUE;
  ctx.textAlign = 'center';
  ctx.font = 'italic 900 108px "Chakra Petch", sans-serif';
  ctx.fillText('TOYO TIRES', w * 0.5, 118);
  return finalizeTexture(canvas, maxAnisotropy, true, false);
}

/**
 * Generates GT rear wing blue endplate with crisp NISMO emblem.
 */
export function createWingEndplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = createCanvas(w, h);

  ctx.fillStyle = ROYAL_BLUE;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  ctx.strokeStyle = 'rgba(224, 236, 255, 0.72)';
  ctx.fillStyle = 'rgba(224, 236, 255, 0.78)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.52, 130, 46, -0.08, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = 'italic 800 58px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NISMO', w * 0.5, h * 0.54);

  // Corner mounting rivets
  ctx.fillStyle = '#cbd5e1';
  [
    [36, 36],
    [w - 36, 36],
    [36, h - 36],
    [w - 36, h - 36],
  ].forEach(([rx, ry]) => {
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
  });

  return finalizeTexture(canvas, maxAnisotropy, true, false);
}

/**
 * Honeycomb mesh texture for upper grille & side bumper ducts.
 */
export function createHoneycombMeshTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size, size);
  ctx.fillStyle = '#090b0f';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#38414e';
  ctx.lineWidth = 4;
  const step = 28;
  for (let y = -step; y < size + step; y += step * 0.86) {
    const offset = Math.round(y / (step * 0.86)) % 2 === 0 ? 0 : step * 0.5;
    for (let x = -step; x < size + step; x += step) {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6;
        const px = x + offset + Math.cos(a) * (step * 0.48);
        const py = y + Math.sin(a) * (step * 0.48);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = finalizeTexture(canvas, maxAnisotropy, true, true);
  tex.repeat.set(3, 1.2);
  return tex;
}

/**
 * Metallic aluminum FMIC intercooler fin core texture.
 */
export function createIntercoolerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = createCanvas(w, h);
  ctx.fillStyle = '#6f7987';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 16) {
    ctx.fillStyle = '#b9c3d0';
    ctx.fillRect(0, y, w, 6);
    ctx.fillStyle = '#252b34';
    ctx.fillRect(0, y + 6, w, 10);
    ctx.fillStyle = '#687382';
    for (let x = 0; x < w; x += 8) {
      ctx.fillRect(x, y + 6, 2.5, 10);
    }
  }
  return finalizeTexture(canvas, maxAnisotropy, true, false);
}

/**
 * Cross-drilled ventilated brake rotor disc texture.
 */
export function createBrakeRotorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = createCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#757d88';
  ctx.fillRect(0, 0, size, size);

  for (let r = 82; r < 248; r += 3) {
    const shade = 122 + Math.sin(r * 0.7) * 20;
    ctx.strokeStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#1f242c';
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    ctx.strokeStyle = '#14171c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 124, cy + Math.sin(a) * 124);
    ctx.lineTo(cx + Math.cos(a + 0.16) * 232, cy + Math.sin(a + 0.16) * 232);
    ctx.stroke();

    ctx.fillStyle = '#0f1216';
    for (let j = 0; j < 4; j++) {
      const rr = 135 + j * 28;
      const aa = a + 0.36 + j * 0.04;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTexture(canvas, maxAnisotropy, true, false);
}

/**
 * Procedural performance tire tread bump texture.
 */
export function createTireTreadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = createCanvas(w, h);
  ctx.fillStyle = '#7f7f7f';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#1d1d1d';
  [54, 108, 148, 202].forEach((y) => ctx.fillRect(0, y, w, 12));

  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 7;
  for (let x = 0; x < w + 64; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x - 24, 54);
    ctx.moveTo(x, 256);
    ctx.lineTo(x - 24, 202);
    ctx.stroke();
  }

  const tex = finalizeTexture(canvas, maxAnisotropy, false, true);
  tex.repeat.set(8, 1);
  return tex;
}

/**
 * Rich dark polished pit-garage epoxy concrete floor texture matching reference photo.
 */
export function createGarageFloorTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const [albedoCanvas, aCtx] = createCanvas(size, size);
  const [roughCanvas, rCtx] = createCanvas(size, size);

  aCtx.fillStyle = '#262c34';
  aCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#2c2c2c';
  rCtx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const radius = 28 + rand() * 100;
    const shade = 34 + Math.floor(rand() * 24);
    const grd = aCtx.createRadialGradient(x, y, 2, x, y, radius);
    grd.addColorStop(0, `rgba(${shade},${shade + 4},${shade + 9},0.22)`);
    grd.addColorStop(1, 'rgba(38,44,52,0)');
    aCtx.fillStyle = grd;
    aCtx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

    const rShade = 22 + Math.floor(rand() * 54);
    const rGrd = rCtx.createRadialGradient(x, y, 2, x, y, radius);
    rGrd.addColorStop(0, `rgba(${rShade},${rShade},${rShade},0.34)`);
    rGrd.addColorStop(1, 'rgba(44,44,44,0)');
    rCtx.fillStyle = rGrd;
    rCtx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  // Expansion joints
  aCtx.strokeStyle = 'rgba(12, 15, 20, 0.7)';
  aCtx.lineWidth = 3;
  aCtx.strokeRect(0, 0, size, size);
  aCtx.beginPath();
  aCtx.moveTo(size / 2, 0);
  aCtx.lineTo(size / 2, size);
  aCtx.moveTo(0, size / 2);
  aCtx.lineTo(size, size / 2);
  aCtx.stroke();

  rCtx.strokeStyle = 'rgba(170, 170, 170, 0.72)';
  rCtx.lineWidth = 4;
  rCtx.strokeRect(0, 0, size, size);
  rCtx.beginPath();
  rCtx.moveTo(size / 2, 0);
  rCtx.lineTo(size / 2, size);
  rCtx.moveTo(0, size / 2);
  rCtx.lineTo(size, size / 2);
  rCtx.stroke();

  const map = finalizeTexture(albedoCanvas, maxAnisotropy, true, true);
  map.repeat.set(6, 6);
  const roughnessMap = finalizeTexture(roughCanvas, maxAnisotropy, false, true);
  roughnessMap.repeat.set(6, 6);
  return { map, roughnessMap };
}

/**
 * Soft radial contact shadow placed flush under the R34 chassis.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const [canvas, ctx] = createCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.48);
  grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.92)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.68)');
  grad.addColorStop(0.78, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft blue neon underglow floor projection map (matches segmented tube layout).
 */
export function createUnderglowPoolTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const [canvas, ctx] = createCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  const addGlow = (x: number, y: number, rx: number, ry: number, alpha = 0.88) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(48, 138, 255, ${alpha})`);
    g.addColorStop(0.45, `rgba(22, 82, 255, ${alpha * 0.58})`);
    g.addColorStop(1, 'rgba(8, 36, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
    ctx.restore();
  };

  addGlow(w * 0.5, h * 0.87, 165, 82, 0.9);
  [0.34, 0.5, 0.66].forEach((vy) => {
    addGlow(w * 0.21, h * vy, 88, 112, 0.84);
    addGlow(w * 0.79, h * vy, 88, 112, 0.84);
  });
  addGlow(w * 0.5, h * 0.13, 165, 84, 0.9);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
