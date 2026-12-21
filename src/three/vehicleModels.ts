import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { VehicleModelId } from '../core/vehicleCatalog';
import { createSkylineR34 } from './skylineR34';

/**
 * Unified 3D vehicle rig interface shared across Lobby Showroom,
 * Race Player Vehicle, and Race AI Opponents.
 */
export interface VehicleRig {
  modelId: VehicleModelId;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  steeringPivots: THREE.Object3D[];
  rollingPivots: THREE.Object3D[];
  /** Exhaust flame anchor coordinates relative to bodyGroup (local +Z front, -Z rear) */
  exhaustOffsets: Array<[number, number, number]>;
  setHeadlights: (on: boolean) => void;
  setUnderglow: (intensity: number) => void;
  setSteeringDeg: (deg: number) => void;
  spinWheels: (deltaRad: number) => void;
  dispose: () => void;
}

/**
 * Ready-to-use external GLB/GLTF loader hook so future high-poly assets can be
 * dropped into VEHICLE_CATALOG[i].glbUrl without changing Showroom or Race code.
 */
export async function loadExternalGlbVehicle(
  url: string,
  modelId: VehicleModelId,
): Promise<VehicleRig> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.add(gltf.scene);
  root.add(bodyGroup);
  return {
    modelId,
    root,
    bodyGroup,
    steeringPivots: [],
    rollingPivots: [],
    exhaustOffsets: [
      [-0.4, 0.25, -2.35],
      [0.4, 0.25, -2.35],
    ],
    setHeadlights: () => {},
    setUnderglow: () => {},
    setSteeringDeg: () => {},
    spinWheels: () => {},
    dispose: () => {
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mat) => mat?.dispose());
        }
      });
    },
  };
}

interface CustomBlueprint {
  bodyColor: string;
  secondaryColor: string;
  wheelColor: string;
  caliperColor: string;
  width: number;
  length: number;
  wheelbaseHalf: number;
  wheelRadius: number;
  profile: Array<[number, number]>; // side silhouette (z=front +, y=up)
  wingStyle: 'hoop' | 'rally' | 'duck' | 'swan' | 'low' | 'active' | 'none';
  tailStyle: 'quadRound' | 'bar' | 'blade' | 'yBlade' | 'evoBar';
  headStyle: 'dual' | 'horseshoe' | 'round' | 'sharp';
  exhaustOffsets: Array<[number, number, number]>;
  twoToneRear?: boolean;
  hoodScoop?: boolean;
}

const BLUEPRINTS: Record<Exclude<VehicleModelId, 'skyline-r34'>, CustomBlueprint> = {
  'supra-mk4': {
    bodyColor: '#dc2626',
    secondaryColor: '#18181b',
    wheelColor: '#d1d5db',
    caliperColor: '#facc15',
    width: 1.84,
    length: 4.52,
    wheelbaseHalf: 1.28,
    wheelRadius: 0.34,
    profile: [
      [-2.20, 0.24],
      [2.22, 0.20],
      [2.26, 0.50],
      [1.82, 0.72],
      [0.82, 0.84],
      [0.08, 1.24],
      [-0.78, 1.24],
      [-1.58, 0.88],
      [-2.18, 0.80],
    ],
    wingStyle: 'hoop',
    tailStyle: 'quadRound',
    headStyle: 'round',
    exhaustOffsets: [[0.56, 0.24, -2.26]],
  },
  'evo-ix': {
    bodyColor: '#f1f5f9',
    secondaryColor: '#b91c1c',
    wheelColor: '#d4a72c',
    caliperColor: '#dc2626',
    width: 1.80,
    length: 4.49,
    wheelbaseHalf: 1.32,
    wheelRadius: 0.34,
    profile: [
      [-2.20, 0.24],
      [2.20, 0.22],
      [2.24, 0.64],
      [1.68, 0.78],
      [0.88, 0.86],
      [0.34, 1.40],
      [-0.95, 1.40],
      [-1.48, 0.90],
      [-2.20, 0.86],
    ],
    wingStyle: 'rally',
    tailStyle: 'evoBar',
    headStyle: 'sharp',
    exhaustOffsets: [[0.52, 0.24, -2.25]],
    hoodScoop: true,
  },
  'gtr-r35': {
    bodyColor: '#1e3a5f',
    secondaryColor: '#111827',
    wheelColor: '#374151',
    caliperColor: '#f97316',
    width: 1.92,
    length: 4.68,
    wheelbaseHalf: 1.39,
    wheelRadius: 0.36,
    profile: [
      [-2.30, 0.22],
      [2.32, 0.20],
      [2.34, 0.58],
      [1.76, 0.78],
      [0.82, 0.88],
      [0.10, 1.32],
      [-0.84, 1.30],
      [-1.68, 0.94],
      [-2.30, 0.88],
    ],
    wingStyle: 'low',
    tailStyle: 'quadRound',
    headStyle: 'dual',
    exhaustOffsets: [
      [-0.58, 0.24, -2.35],
      [0.58, 0.24, -2.35],
    ],
  },
  'porsche-gt3rs': {
    bodyColor: '#f97316',
    secondaryColor: '#18181b',
    wheelColor: '#1f2937',
    caliperColor: '#facc15',
    width: 1.90,
    length: 4.56,
    wheelbaseHalf: 1.24,
    wheelRadius: 0.35,
    profile: [
      [-2.24, 0.22],
      [2.24, 0.18],
      [2.26, 0.48],
      [1.72, 0.74],
      [0.95, 0.82],
      [0.24, 1.26],
      [-0.58, 1.26],
      [-1.45, 0.92],
      [-2.22, 0.78],
    ],
    wingStyle: 'swan',
    tailStyle: 'bar',
    headStyle: 'round',
    exhaustOffsets: [
      [-0.14, 0.26, -2.28],
      [0.14, 0.26, -2.28],
    ],
  },
  huracan: {
    bodyColor: '#0284c7',
    secondaryColor: '#0f172a',
    wheelColor: '#111827',
    caliperColor: '#facc15',
    width: 1.96,
    length: 4.52,
    wheelbaseHalf: 1.31,
    wheelRadius: 0.34,
    profile: [
      [-2.24, 0.18],
      [2.24, 0.15],
      [2.26, 0.36],
      [1.52, 0.64],
      [0.64, 0.82],
      [0.02, 1.14],
      [-0.86, 1.14],
      [-1.72, 0.82],
      [-2.24, 0.72],
    ],
    wingStyle: 'duck',
    tailStyle: 'yBlade',
    headStyle: 'sharp',
    exhaustOffsets: [
      [-0.38, 0.28, -2.28],
      [0.38, 0.28, -2.28],
    ],
  },
  'mclaren-720s': {
    bodyColor: '#ea580c',
    secondaryColor: '#0f172a',
    wheelColor: '#27272a',
    caliperColor: '#fb923c',
    width: 1.96,
    length: 4.54,
    wheelbaseHalf: 1.33,
    wheelRadius: 0.34,
    profile: [
      [-2.24, 0.18],
      [2.24, 0.15],
      [2.26, 0.38],
      [1.58, 0.66],
      [0.72, 0.82],
      [0.10, 1.16],
      [-0.74, 1.16],
      [-1.58, 0.82],
      [-2.22, 0.74],
    ],
    wingStyle: 'active',
    tailStyle: 'blade',
    headStyle: 'sharp',
    exhaustOffsets: [
      [-0.24, 0.56, -2.26],
      [0.24, 0.56, -2.26],
    ],
    twoToneRear: true,
  },
  'bugatti-chiron': {
    bodyColor: '#1d4ed8',
    secondaryColor: '#0b1120',
    wheelColor: '#334155',
    caliperColor: '#ef4444',
    width: 2.06,
    length: 4.58,
    wheelbaseHalf: 1.36,
    wheelRadius: 0.36,
    profile: [
      [-2.26, 0.18],
      [2.26, 0.16],
      [2.28, 0.46],
      [1.58, 0.70],
      [0.64, 0.84],
      [-0.08, 1.18],
      [-0.92, 1.18],
      [-1.72, 0.86],
      [-2.26, 0.76],
    ],
    wingStyle: 'active',
    tailStyle: 'bar',
    headStyle: 'horseshoe',
    exhaustOffsets: [
      [-0.20, 0.28, -2.32],
      [0.20, 0.28, -2.32],
    ],
    twoToneRear: true,
  },
};

function createRadialGlowTexture(innerRgba: string, midRgba: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 122);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.5, midRgba);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSculptedCatalogVehicle(
  modelId: Exclude<VehicleModelId, 'skyline-r34'>,
  isSoftwareGl: boolean,
): VehicleRig {
  const bp = BLUEPRINTS[modelId];
  const root = new THREE.Group();
  root.name = `Vehicle_${modelId}`;
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: bp.bodyColor,
      metalness: 0.68,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );
  const secondaryMat = track(
    new THREE.MeshStandardMaterial({
      color: bp.secondaryColor,
      metalness: 0.42,
      roughness: 0.36,
    }),
  );
  const carbonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#11151d',
      metalness: 0.35,
      roughness: 0.46,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#0a1220',
      metalness: 0.85,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.35,
    }),
  );
  const tireMat = track(new THREE.MeshStandardMaterial({ color: '#12151a', roughness: 0.90 }));
  const rimMat = track(
    new THREE.MeshStandardMaterial({ color: bp.wheelColor, metalness: 0.88, roughness: 0.18 }),
  );
  const discMat = track(
    new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.82, roughness: 0.28 }),
  );
  const caliperMat = track(
    new THREE.MeshStandardMaterial({ color: bp.caliperColor, roughness: 0.30, metalness: 0.42 }),
  );
  const headLightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: new THREE.Color('#e0f2fe'),
      emissiveIntensity: 1.15,
      roughness: 0.12,
    }),
  );
  const tailLightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      emissive: new THREE.Color('#ef4444'),
      emissiveIntensity: 1.45,
      roughness: 0.18,
    }),
  );
  const exhaustMat = track(
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.94, roughness: 0.16 }),
  );

  // Lower beltline hull (keeps cabin separate & tapered like a real sports car)
  const beltY = bp.profile[4][1]; // hood/trunk deck shoulder height
  const roofY = bp.profile[5][1];
  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(bp.profile[0][0], bp.profile[0][1]);
  lowerShape.lineTo(bp.profile[1][0], bp.profile[1][1]);
  lowerShape.lineTo(bp.profile[2][0], bp.profile[2][1]);
  lowerShape.lineTo(bp.profile[3][0], bp.profile[3][1]);
  lowerShape.lineTo(bp.profile[4][0], beltY);
  lowerShape.lineTo(bp.profile[7][0], beltY + 0.04);
  lowerShape.lineTo(bp.profile[8][0], bp.profile[8][1]);
  lowerShape.closePath();

  const lowerWidth = bp.width - 0.14;
  const lowerGeo = track(
    new THREE.ExtrudeGeometry(lowerShape, {
      depth: lowerWidth,
      bevelEnabled: true,
      bevelThickness: 0.075,
      bevelSize: 0.055,
      bevelSegments: isSoftwareGl ? 2 : 3,
    }),
  );
  lowerGeo.translate(0, 0, -lowerWidth * 0.5);
  lowerGeo.rotateY(-Math.PI / 2); // +X nose -> +Z forward
  const lowerBody = new THREE.Mesh(lowerGeo, paintMat);
  lowerBody.castShadow = !isSoftwareGl;
  lowerBody.receiveShadow = true;
  bodyGroup.add(lowerBody);

  // Sculpted tapered upper greenhouse (narrower than body waist, sleek curved glass!)
  const glassShape = new THREE.Shape();
  glassShape.moveTo(bp.profile[4][0] - 0.04, beltY - 0.02);
  glassShape.lineTo(bp.profile[5][0] + 0.04, roofY - 0.04);
  glassShape.lineTo(bp.profile[6][0] - 0.04, roofY - 0.04);
  glassShape.lineTo(bp.profile[7][0] + 0.05, beltY + 0.02);
  glassShape.closePath();

  const cabinWidth = bp.width - 0.44;
  const cabinGeo = track(
    new THREE.ExtrudeGeometry(glassShape, {
      depth: cabinWidth,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.03,
      bevelSegments: 2,
    }),
  );
  cabinGeo.translate(0, 0, -cabinWidth * 0.5);
  cabinGeo.rotateY(-Math.PI / 2);
  const greenhouse = new THREE.Mesh(cabinGeo, glassMat);
  greenhouse.castShadow = !isSoftwareGl;
  bodyGroup.add(greenhouse);

  // Painted roof cap panel sitting flush on top of the greenhouse
  const roofLen = Math.max(0.55, bp.profile[5][0] - bp.profile[6][0] + 0.14);
  const roofCenterZ = (bp.profile[5][0] + bp.profile[6][0]) * 0.5;
  const roofCap = new THREE.Mesh(
    track(new THREE.BoxGeometry(cabinWidth + 0.04, 0.06, roofLen)),
    bp.twoToneRear ? secondaryMat : paintMat,
  );
  roofCap.position.set(0, roofY - 0.01, roofCenterZ);
  bodyGroup.add(roofCap);

  // Subtle side fender flares around wheel arches
  const skirtGeo = track(new THREE.BoxGeometry(bp.width + 0.04, 0.10, bp.wheelbaseHalf * 1.55));
  const skirt = new THREE.Mesh(skirtGeo, carbonMat);
  skirt.position.set(0, 0.21, 0);
  bodyGroup.add(skirt);

  // Front splitter & aggressive rear diffuser with fins
  const splitter = new THREE.Mesh(
    track(new THREE.BoxGeometry(bp.width + 0.04, 0.055, 0.34)),
    carbonMat,
  );
  splitter.position.set(0, 0.175, bp.length * 0.475);
  bodyGroup.add(splitter);

  const diffuser = new THREE.Mesh(
    track(new THREE.BoxGeometry(bp.width - 0.18, 0.22, 0.18)),
    carbonMat,
  );
  diffuser.position.set(0, 0.26, -bp.length * 0.485);
  bodyGroup.add(diffuser);
  for (const fx of [-0.52, -0.26, 0, 0.26, 0.52]) {
    const fin = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.18, 0.24)), secondaryMat);
    fin.position.set(fx, 0.23, -bp.length * 0.495);
    bodyGroup.add(fin);
  }

  // Optional rally hood scoop (Evo IX)
  if (bp.hoodScoop) {
    const scoop = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.56, 0.085, 0.46)),
      carbonMat,
    );
    scoop.position.set(0, beltY + 0.02, 1.32);
    bodyGroup.add(scoop);
  }

  // Bugatti iconic horseshoe front grille & C-line accent
  if (bp.headStyle === 'horseshoe') {
    const grille = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.30, 0.26, 0.12, 16)),
      carbonMat,
    );
    grille.rotation.x = Math.PI / 2;
    grille.position.set(0, 0.34, bp.length * 0.495);
    bodyGroup.add(grille);
    const ring = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.30, 0.028, 8, 22)),
      exhaustMat,
    );
    ring.position.set(0, 0.34, bp.length * 0.50);
    bodyGroup.add(ring);
  }

  // Side mirrors on stalks
  const mirrorGeo = track(new THREE.BoxGeometry(0.20, 0.085, 0.14));
  const stalkGeo = track(new THREE.BoxGeometry(0.10, 0.06, 0.05));
  for (const sx of [-1, 1]) {
    const mir = new THREE.Mesh(mirrorGeo, paintMat);
    mir.position.set(sx * (bp.width * 0.50), beltY + 0.09, 0.62);
    const st = new THREE.Mesh(stalkGeo, carbonMat);
    st.position.set(sx * (bp.width * 0.43), beltY + 0.05, 0.62);
    bodyGroup.add(mir, st);
  }

  // Signature Rear Wings (sleek & proportional!)
  const rz = -bp.length * 0.43;
  const deckY = bp.profile[bp.profile.length - 1][1];
  if (bp.wingStyle === 'hoop') {
    // Low, wide, iconic Toyota Supra MK4 sculpted arched hoop wing directly on rear decklid
    const hoopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-bp.width * 0.42, deckY + 0.01, rz + 0.05),
      new THREE.Vector3(-bp.width * 0.40, deckY + 0.27, rz - 0.05),
      new THREE.Vector3(0, deckY + 0.30, rz - 0.07),
      new THREE.Vector3(bp.width * 0.40, deckY + 0.27, rz - 0.05),
      new THREE.Vector3(bp.width * 0.42, deckY + 0.01, rz + 0.05),
    ]);
    const hoopGeo = track(new THREE.TubeGeometry(hoopCurve, 24, 0.042, 8, false));
    const hoopMesh = new THREE.Mesh(hoopGeo, paintMat);
    hoopMesh.castShadow = !isSoftwareGl;
    // Wide center aero blade integrated cleanly across the top of the arch
    const blade = new THREE.Mesh(
      track(new THREE.BoxGeometry(bp.width * 0.72, 0.045, 0.24)),
      paintMat,
    );
    blade.position.set(0, deckY + 0.295, rz - 0.06);
    blade.rotation.x = 0.08;
    blade.castShadow = !isSoftwareGl;
    bodyGroup.add(hoopMesh, blade);
  } else if (bp.wingStyle === 'rally' || bp.wingStyle === 'swan' || bp.wingStyle === 'low') {
    const h = bp.wingStyle === 'rally' ? 0.30 : bp.wingStyle === 'swan' ? 0.34 : 0.16;
    const blade = new THREE.Mesh(
      track(new THREE.BoxGeometry(bp.width - 0.02, 0.045, bp.wingStyle === 'swan' ? 0.32 : 0.24)),
      bp.wingStyle === 'swan' ? carbonMat : paintMat,
    );
    blade.position.set(0, deckY + h, rz);
    blade.rotation.x = 0.08;
    blade.castShadow = !isSoftwareGl;
    bodyGroup.add(blade);
    const strutGeo = track(new THREE.BoxGeometry(0.045, h, 0.14));
    for (const sx of [-0.46, 0.46]) {
      const st = new THREE.Mesh(strutGeo, carbonMat);
      st.position.set(sx, deckY + h * 0.5, rz + 0.02);
      bodyGroup.add(st);
    }
    const endGeo = track(new THREE.BoxGeometry(0.032, 0.20, 0.34));
    for (const sx of [-1, 1]) {
      const ep = new THREE.Mesh(endGeo, secondaryMat);
      ep.position.set(sx * (bp.width * 0.49), deckY + h, rz);
      bodyGroup.add(ep);
    }
  } else if (bp.wingStyle === 'duck' || bp.wingStyle === 'active') {
    const lip = new THREE.Mesh(
      track(new THREE.BoxGeometry(bp.width - 0.18, 0.05, 0.24)),
      carbonMat,
    );
    lip.position.set(0, deckY + 0.06, rz - 0.08);
    lip.rotation.x = 0.22;
    bodyGroup.add(lip);
  }

  // Distinct Recessed Headlights with dark housings
  const fz = bp.length * 0.49;
  for (const sx of [-1, 1]) {
    if (bp.headStyle === 'round') {
      const housing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 14)), carbonMat);
      housing.rotation.x = Math.PI / 2;
      housing.position.set(sx * (bp.width * 0.35), 0.51, fz - 0.03);
      const lens = new THREE.Mesh(track(new THREE.CylinderGeometry(0.105, 0.105, 0.08, 14)), headLightMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(sx * (bp.width * 0.35), 0.51, fz - 0.01);
      bodyGroup.add(housing, lens);
    } else {
      const housing = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.10, 0.08)), carbonMat);
      housing.position.set(sx * (bp.width * 0.33), bp.profile[2][1] - 0.04, fz - 0.03);
      const lens = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 0.06, 0.09)), headLightMat);
      lens.position.set(sx * (bp.width * 0.33), bp.profile[2][1] - 0.04, fz - 0.015);
      bodyGroup.add(housing, lens);
    }
  }

  // Recessed rear fascia + Signature Taillights (placed cleanly outside ExtrudeGeometry bevel!)
  const minProfileX = bp.profile.reduce((acc, pt) => Math.min(acc, pt[0]), Infinity);
  const backZ = minProfileX - 0.055;
  const tailPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(bp.width - 0.14, 0.26, 0.06)),
    carbonMat,
  );
  tailPanel.position.set(0, 0.62, backZ - 0.015);
  bodyGroup.add(tailPanel);

  if (bp.tailStyle === 'quadRound') {
    const tlGeo = track(new THREE.CylinderGeometry(0.088, 0.088, 0.06, 16));
    tlGeo.rotateX(Math.PI / 2);
    for (const tx of [-0.64, -0.43, 0.43, 0.64]) {
      const tl = new THREE.Mesh(tlGeo, tailLightMat);
      tl.position.set(tx, 0.62, backZ - 0.04);
      bodyGroup.add(tl);
    }
  } else if (bp.tailStyle === 'bar') {
    const bar = new THREE.Mesh(
      track(new THREE.BoxGeometry(bp.width - 0.22, 0.062, 0.05)),
      tailLightMat,
    );
    bar.position.set(0, 0.62, backZ - 0.04);
    bodyGroup.add(bar);
  } else {
    const tlGeo = track(new THREE.BoxGeometry(0.46, 0.072, 0.05));
    for (const sx of [-1, 1]) {
      const tl = new THREE.Mesh(tlGeo, tailLightMat);
      tl.position.set(sx * (bp.width * 0.30), 0.62, backZ - 0.04);
      bodyGroup.add(tl);
    }
  }

  // Exhaust tips with dark inner bore
  const exOuterGeo = track(new THREE.CylinderGeometry(0.068, 0.068, 0.20, 14));
  exOuterGeo.rotateX(Math.PI / 2);
  const exInnerGeo = track(new THREE.CylinderGeometry(0.052, 0.052, 0.21, 12));
  exInnerGeo.rotateX(Math.PI / 2);
  bp.exhaustOffsets.forEach(([ex, ey, ez]) => {
    const tip = new THREE.Mesh(exOuterGeo, exhaustMat);
    tip.position.set(ex, ey, ez + 0.07);
    const bore = new THREE.Mesh(exInnerGeo, carbonMat);
    bore.position.set(ex, ey, ez + 0.06);
    bodyGroup.add(tip, bore);
  });

  // Soft radial floor contact shadow (ZERO hard dark rectangle!)
  const shadowTex = track(createRadialGlowTexture('rgba(4,6,10,0.68)', 'rgba(4,6,10,0.28)'));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const shadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(bp.width + 0.75, bp.length + 0.75)),
    shadowMat,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  root.add(shadow);

  // Soft radial blue underglow pool (ZERO solid blue box!)
  const glowTex = track(createRadialGlowTexture('rgba(56,189,248,0.85)', 'rgba(37,99,235,0.32)'));
  const glowMat = track(
    new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const glowPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(bp.width + 0.9, bp.length + 0.65)),
    glowMat,
  );
  glowPlane.rotation.x = -Math.PI / 2;
  glowPlane.position.y = 0.018;
  root.add(glowPlane);

  // 4 Realistic Multi-Spoke Steerable & Rolling Wheels with brake discs & calipers
  const steeringPivots: THREE.Object3D[] = [];
  const rollingPivots: THREE.Object3D[] = [];
  const r = bp.wheelRadius;
  const tireGeo = track(new THREE.CylinderGeometry(r, r, 0.27, 24));
  tireGeo.rotateZ(Math.PI / 2);
  const barrelGeo = track(new THREE.CylinderGeometry(r * 0.70, r * 0.70, 0.275, 20));
  barrelGeo.rotateZ(Math.PI / 2);
  const lipGeo = track(new THREE.TorusGeometry(r * 0.68, 0.022, 8, 24));
  lipGeo.rotateY(Math.PI / 2);
  const discGeo = track(new THREE.CylinderGeometry(r * 0.50, r * 0.50, 0.04, 18));
  discGeo.rotateZ(Math.PI / 2);
  const spokeGeo = track(new THREE.BoxGeometry(0.032, r * 1.32, 0.042));
  const hubGeo = track(new THREE.CylinderGeometry(r * 0.16, r * 0.16, 0.30, 12));
  hubGeo.rotateZ(Math.PI / 2);
  const calGeo = track(new THREE.BoxGeometry(0.09, 0.18, 0.12));

  const halfTrack = bp.width * 0.46;
  const wheelPositions: Array<[number, number, boolean]> = [
    [halfTrack, bp.wheelbaseHalf, true],
    [-halfTrack, bp.wheelbaseHalf, true],
    [halfTrack, -bp.wheelbaseHalf, false],
    [-halfTrack, -bp.wheelbaseHalf, false],
  ];

  wheelPositions.forEach(([wx, wz, isFront]) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, r, wz);
    if (isFront) steeringPivots.push(steerPivot);

    const outSign = wx > 0 ? 1 : -1;
    const rollPivot = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const barrel = new THREE.Mesh(barrelGeo, carbonMat);
    const lip = new THREE.Mesh(lipGeo, rimMat);
    lip.position.x = outSign * 0.125;
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.x = outSign * 0.02;
    const hub = new THREE.Mesh(hubGeo, rimMat);
    rollPivot.add(tire, barrel, lip, disc, hub);

    // 5 split-spoke metallic rim geometry
    for (let s = 0; s < 3; s++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.position.x = outSign * 0.115;
      sp.rotation.x = (s / 3) * Math.PI;
      rollPivot.add(sp);
    }

    steerPivot.add(rollPivot);
    rollingPivots.push(rollPivot);

    const caliper = new THREE.Mesh(calGeo, caliperMat);
    caliper.position.set(outSign * 0.055, 0.02, isFront ? -r * 0.38 : r * 0.38);
    steerPivot.add(caliper);

    root.add(steerPivot);
  });

  return {
    modelId,
    root,
    bodyGroup,
    steeringPivots,
    rollingPivots,
    exhaustOffsets: bp.exhaustOffsets,
    setHeadlights: (on: boolean) => {
      headLightMat.emissiveIntensity = on ? 1.5 : 0.1;
      tailLightMat.emissiveIntensity = on ? 1.65 : 0.25;
    },
    setUnderglow: (intensity: number) => {
      glowMat.opacity = Math.max(0, Math.min(0.42, intensity * 0.32));
    },
    setSteeringDeg: (deg: number) => {
      const rad = THREE.MathUtils.degToRad(deg);
      steeringPivots.forEach((p) => {
        p.rotation.y = rad;
      });
    },
    spinWheels: (deltaRad: number) => {
      rollingPivots.forEach((p) => {
        p.rotation.x += deltaRad;
      });
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Primary factory: preserves the exact hand-crafted Nissan Skyline GT-R R34
 * and constructs authentic individual 3D silhouettes for every other catalog vehicle.
 */
export function createCatalogVehicleRig(
  modelId: VehicleModelId,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): VehicleRig {
  if (modelId === 'skyline-r34') {
    const r34 = createSkylineR34(maxAnisotropy, isSoftwareGl);
    return {
      modelId: 'skyline-r34',
      ...r34,
      exhaustOffsets: [
        [0.50, 0.20, -2.46],
        [-0.50, 0.18, -2.32],
      ],
    };
  }
  return createSculptedCatalogVehicle(modelId, isSoftwareGl);
}
