/**
 * Pure TypeScript spline & checkpoint math for CIRCUITO DE TESTES 01.
 * Shared verbatim between client 3D scene and authoritative Colyseus server
 * (zero Three.js DOM dependencies!).
 */

export const TRACK_ROAD_HALF_WIDTH = 9.0;
export const TRACK_BARRIER_HALF_WIDTH = 13.5;

export interface SplinePoint {
  s: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
}

export interface SharedCheckpoint {
  index: number;
  s: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  halfWidth: number;
}

export interface SharedNearestSample {
  s: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  lateralOffset: number;
  distance: number;
}

// Exact same control points as src/race/TrackBuilder.ts!
const CONTROL_POINTS: Array<[number, number]> = [
  [0, -155],
  [0, -20],
  [0, 115],
  [0, 235],
  [-45, 338],
  [-145, 378],
  [-255, 345],
  [-335, 250],
  [-320, 130],
  [-245, 45],
  [-280, -70],
  [-355, -165],
  [-335, -295],
  [-225, -355],
  [-105, -335],
  [-32, -265],
];

/** Closed Catmull-Rom interpolation matching Three.js centripetal/uniform spline closely */
function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleRawCurve(u: number): [number, number] {
  const n = CONTROL_POINTS.length;
  const wrapped = ((u % 1) + 1) % 1;
  const f = wrapped * n;
  const i = Math.floor(f);
  const t = f - i;
  const p0 = CONTROL_POINTS[(i - 1 + n) % n];
  const p1 = CONTROL_POINTS[i % n];
  const p2 = CONTROL_POINTS[(i + 1) % n];
  const p3 = CONTROL_POINTS[(i + 2) % n];
  return [
    catmullRom(p0[0], p1[0], p2[0], p3[0], t),
    catmullRom(p0[1], p1[1], p2[1], p3[1], t),
  ];
}

export interface SharedTrackData {
  samples: SplinePoint[];
  checkpoints: SharedCheckpoint[];
  totalLength: number;
  getFrameAt: (s: number) => SplinePoint;
  findNearestTrackPoint: (x: number, z: number, hintS?: number) => SharedNearestSample;
  getStartGridSlot: (gridIndex: number) => { x: number; z: number; heading: number; lateral: number };
}

let cachedTrack: SharedTrackData | null = null;

export function getSharedTrackData(): SharedTrackData {
  if (cachedTrack) return cachedTrack;

  const SAMPLE_COUNT = 300;
  const rawPts: Array<[number, number]> = [];
  const cumLen: number[] = [0];
  let total = 0;

  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const pt = sampleRawCurve(i / SAMPLE_COUNT);
    rawPts.push(pt);
    if (i > 0) {
      total += Math.hypot(pt[0] - rawPts[i - 1][0], pt[1] - rawPts[i - 1][1]);
      cumLen.push(total);
    }
  }

  // Arc-length re-parameterize so s in [0, 1) corresponds cleanly to physical distance
  const sampleAtArcLen = (targetLen: number): [number, number] => {
    const wrapped = ((targetLen % total) + total) % total;
    let lo = 0;
    let hi = SAMPLE_COUNT;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] < wrapped) lo = mid + 1;
      else hi = mid;
    }
    const i1 = Math.max(1, lo);
    const l0 = cumLen[i1 - 1];
    const l1 = cumLen[i1];
    const frac = l1 > l0 ? (wrapped - l0) / (l1 - l0) : 0;
    return [
      rawPts[i1 - 1][0] + (rawPts[i1][0] - rawPts[i1 - 1][0]) * frac,
      rawPts[i1 - 1][1] + (rawPts[i1][1] - rawPts[i1 - 1][1]) * frac,
    ];
  };

  // Shift arc-length s=0 to match start/finish line near (0, -20)
  let startBestLen = 0;
  let startBestDist = Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const d = Math.hypot(rawPts[i][0] - 0, rawPts[i][1] - 0);
    if (d < startBestDist) {
      startBestDist = d;
      startBestLen = cumLen[i];
    }
  }

  const samples: SplinePoint[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const s = i / SAMPLE_COUNT;
    const len = startBestLen + s * total;
    const [x, z] = sampleAtArcLen(len);
    const [xp, zp] = sampleAtArcLen(len + 1.5);
    const [xm, zm] = sampleAtArcLen(len - 1.5);
    const dx = xp - xm;
    const dz = zp - zm;
    const dLen = Math.hypot(dx, dz) || 1;
    const tx = dx / dLen;
    const tz = dz / dLen;
    const nx = tz;
    const nz = -tx;
    samples.push({ s, x, z, tx, tz, nx, nz });
  }

  const getFrameAt = (s: number): SplinePoint => {
    const wrapped = ((s % 1) + 1) % 1;
    const idx = Math.floor(wrapped * SAMPLE_COUNT) % SAMPLE_COUNT;
    return samples[idx];
  };

  const findNearestTrackPoint = (x: number, z: number, hintS?: number): SharedNearestSample => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintS !== undefined) {
      const centerIdx = Math.floor((((hintS % 1) + 1) % 1) * SAMPLE_COUNT);
      for (let off = -24; off <= 24; off++) {
        const idx = (centerIdx + off + SAMPLE_COUNT) % SAMPLE_COUNT;
        const sp = samples[idx];
        const dx = x - sp.x;
        const dz = z - sp.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = idx;
        }
      }
      if (bestDistSq > 45 * 45) {
        bestDistSq = Infinity;
      }
    }

    if (bestDistSq === Infinity) {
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
    const lateralOffset = (x - sp.x) * sp.nx + (z - sp.z) * sp.nz;
    return {
      s: sp.s,
      x: sp.x,
      z: sp.z,
      tx: sp.tx,
      tz: sp.tz,
      nx: sp.nx,
      nz: sp.nz,
      lateralOffset,
      distance: Math.sqrt(bestDistSq),
    };
  };

  const checkpoints: SharedCheckpoint[] = [];
  for (let i = 0; i < 8; i++) {
    const s = i / 8;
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
      halfWidth: TRACK_BARRIER_HALF_WIDTH,
    });
  }

  const getStartGridSlot = (gridIndex: number) => {
    const clamped = Math.max(0, Math.min(7, gridIndex));
    const row = Math.floor(clamped / 2);
    const col = clamped % 2;
    const lateral = col === 0 ? -3.4 : 3.4;
    const distBack = 9.0 + row * 8.2 + col * 1.4;
    const sBack = ((1 - distBack / total) % 1 + 1) % 1;
    const frame = getFrameAt(sBack);
    return {
      x: frame.x + frame.nx * lateral,
      z: frame.z + frame.nz * lateral,
      heading: Math.atan2(frame.tx, frame.tz),
      lateral,
    };
  };

  cachedTrack = {
    samples,
    checkpoints,
    totalLength: total,
    getFrameAt,
    findNearestTrackPoint,
    getStartGridSlot,
  };
  return cachedTrack;
}
