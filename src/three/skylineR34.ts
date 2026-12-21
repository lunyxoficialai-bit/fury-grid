import * as THREE from 'three';
import { R34_SPECS, degToRad, getWheelPositions } from '../core/carSpecs';
import {
  createBrakeRotorTexture,
  createContactShadowTexture,
  createFrontBumperBridgeTexture,
  createFrontLipTexture,
  createGtrBadgeTexture,
  createHoneycombMeshTexture,
  createHoodLiveryTexture,
  createIntercoolerTexture,
  createRearPlateTexture,
  createSideLiveryTexture,
  createTireTreadTexture,
  createToyoDecalTexture,
  createUnderglowPoolTexture,
  createWingEndplateTexture,
} from './textures';

export interface SkylineR34Rig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  steeringPivots: THREE.Object3D[];
  rollingPivots: THREE.Object3D[];
  setHeadlights: (on: boolean) => void;
  setUnderglow: (intensity: number) => void;
  setSteeringDeg: (deg: number) => void;
  spinWheels: (deltaRad: number) => void;
  dispose: () => void;
}

/**
 * Smooth lofted surface between longitudinal cross-sections (outward +Y normals).
 * stations ordered front (+Z) -> rear (-Z); points ordered right (-X) -> left (+X).
 */
function buildLoftedSurface(
  stations: Array<{ z: number; points: Array<[number, number]> }>,
  flipWinding = true,
): THREE.BufferGeometry {
  const rows = stations.length;
  const cols = stations[0].points.length;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const st = stations[r];
    const v = r / (rows - 1);
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const [x, y] = st.points[c];
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = st.z;

      uvs[idx * 2] = c / (cols - 1);
      uvs[idx * 2 + 1] = v;
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = r * cols + c + 1;
      const d = (r + 1) * cols + c;
      const e = (r + 1) * cols + c + 1;
      if (!flipWinding) {
        indices.push(a, d, b);
        indices.push(b, d, e);
      } else {
        indices.push(a, b, d);
        indices.push(b, e, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an extruded R34 side silhouette with clean wheel arch cutouts.
 * Note: front stops at z=2.13 and rear at z=-2.18 so sculpted bumpers & fascia
 * assemblies sit cleanly PROUD in front/behind without any Z-fighting or burying!
 */
function createLowerBodyShape(zFront = 2.13, zRear = -2.18): THREE.Shape {
  const s = new THREE.Shape();
  const rRear = 0.376;
  const rFront = 0.376;
  const rearZ = R34_SPECS.rearAxleZ;
  const frontZ = R34_SPECS.frontAxleZ;
  const wheelY = R34_SPECS.wheelRadius;

  // Shape coordinates: x = Z (rear negative -> front positive), y = Y
  s.moveTo(zRear, 0.21);
  s.lineTo(-2.02, 0.165);
  s.lineTo(rearZ - rRear, 0.165);

  // Rear wheel arch cutout
  const archSteps = 22;
  for (let i = 0; i <= archSteps; i++) {
    const a = Math.PI - (i / archSteps) * Math.PI;
    s.lineTo(rearZ + Math.cos(a) * rRear, wheelY + Math.sin(a) * (rRear + 0.012));
  }

  // Aggressive low side skirt between axles
  s.lineTo(rearZ + rRear, 0.132);
  s.lineTo(frontZ - rFront, 0.132);

  // Front wheel arch cutout
  for (let i = 0; i <= archSteps; i++) {
    const a = Math.PI - (i / archSteps) * Math.PI;
    s.lineTo(frontZ + Math.cos(a) * rFront, wheelY + Math.sin(a) * (rFront + 0.012));
  }

  // Front lower chin profile
  s.lineTo(frontZ + rFront, 0.136);
  s.lineTo(zFront, 0.145);
  s.lineTo(zFront, 0.56);
  s.lineTo(zFront - 0.05, 0.65);

  // Hood slope back to windshield base
  s.quadraticCurveTo(1.72, 0.742, 0.88, 0.855);

  // Beltline toward rear quarter & trunk deck
  s.lineTo(-0.35, 0.875);
  s.lineTo(-1.12, 0.89);
  s.lineTo(-1.62, 0.90);
  s.lineTo(zRear + 0.02, 0.882);
  s.lineTo(zRear, 0.56);
  s.lineTo(zRear, 0.21);

  return s;
}

function createCabinSideShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-1.42, 0.885);
  s.lineTo(0.89, 0.848);
  s.quadraticCurveTo(0.55, 1.12, 0.25, 1.312);
  s.quadraticCurveTo(-0.08, 1.352, -0.52, 1.334);
  s.quadraticCurveTo(-0.98, 1.18, -1.42, 0.885);
  return s;
}

/**
 * Re-maps extruded side geometry UVs in car coordinates.
 * flipU = true for Left side (+X) so canvas x=0 (LEFT) aligns with +Z (FRONT).
 */
function applyPlanarSideUVs(
  geo: THREE.BufferGeometry,
  zMin: number,
  zMax: number,
  yMin: number,
  yMax: number,
  flipU = false,
) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const zSpan = zMax - zMin;
  const ySpan = yMax - yMin;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    const rawU = Math.max(0, Math.min(1, (z - zMin) / zSpan));
    uv[i * 2] = flipU ? 1 - rawU : rawU;
    uv[i * 2 + 1] = Math.max(0, Math.min(1, (y - yMin) / ySpan));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export function createSkylineR34(maxAnisotropy: number, isSoftwareGl: boolean): SkylineR34Rig {
  const root = new THREE.Group();
  root.name = 'Skyline_R34_GTR';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'R34_Body_Shell';
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Procedural Textures ---
  const sideLeftTex = track(createSideLiveryTexture('left', maxAnisotropy));
  const sideRightTex = track(createSideLiveryTexture('right', maxAnisotropy));
  const hoodTex = track(createHoodLiveryTexture(maxAnisotropy));
  const bridgeTex = track(createFrontBumperBridgeTexture(maxAnisotropy));
  const lipTex = track(createFrontLipTexture(maxAnisotropy));
  const gtrBadgeTex = track(createGtrBadgeTexture(maxAnisotropy));
  const rearPlateTex = track(createRearPlateTexture(maxAnisotropy));
  const toyoTex = track(createToyoDecalTexture(maxAnisotropy));
  const wingEndTex = track(createWingEndplateTexture(maxAnisotropy));
  const meshTex = track(createHoneycombMeshTexture(maxAnisotropy));
  const intercoolerTex = track(createIntercoolerTexture(maxAnisotropy));
  const rotorTex = track(createBrakeRotorTexture(maxAnisotropy));
  const tireTreadTex = track(createTireTreadTexture(maxAnisotropy));
  const contactShadowTex = track(createContactShadowTexture());
  const underglowPoolTex = track(createUnderglowPoolTexture());

  // --- Calibrated Metallic PBR Materials (rich gun-silver, never washed-out white!) ---
  const silverPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xaab4c0,
      metalness: 0.82,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.88,
    }),
  );

  const sideLeftMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: sideLeftTex,
      metalness: 0.58,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 0.85,
      side: THREE.DoubleSide,
    }),
  );

  const sideRightMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: sideRightTex,
      metalness: 0.58,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 0.85,
      side: THREE.DoubleSide,
    }),
  );

  const hoodMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: hoodTex,
      metalness: 0.55,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 0.85,
      side: THREE.DoubleSide,
    }),
  );

  const bridgeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: bridgeTex,
      metalness: 0.55,
      roughness: 0.23,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.85,
    }),
  );

  const lipMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: lipTex,
      metalness: 0.55,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.85,
    }),
  );

  const blueWingMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f3694,
      metalness: 0.58,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.95,
    }),
  );

  const wingEndMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: wingEndTex,
      metalness: 0.42,
      roughness: 0.26,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      side: THREE.DoubleSide,
    }),
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x13171d,
      metalness: 0.3,
      roughness: 0.52,
    }),
  );

  const underbodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0d1015,
      metalness: 0.15,
      roughness: 0.88,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd8dfe8,
      metalness: 0.96,
      roughness: 0.12,
      envMapIntensity: 1.1,
    }),
  );

  const aluminumMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xaab4c2,
      metalness: 0.88,
      roughness: 0.28,
      envMapIntensity: 1.0,
    }),
  );

  const gunmetalRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x67707e,
      metalness: 0.8,
      roughness: 0.26,
      envMapIntensity: 1.05,
    }),
  );

  const bremboRedMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe01f1f,
      metalness: 0.28,
      roughness: 0.22,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x191c22,
      metalness: 0.04,
      roughness: 0.86,
      bumpMap: tireTreadTex,
      bumpScale: 0.015,
    }),
  );

  const rotorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rotorTex,
      metalness: 0.85,
      roughness: 0.32,
    }),
  );

  // Sleek dark smoked R34 window tint (matching all orthographic references)
  const smokedGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x080b10,
      metalness: 0.18,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.93,
      envMapIntensity: 0.95,
    }),
  );

  const headlightLensMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e131b,
      metalness: 0.22,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.42,
    }),
  );

  const grilleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: meshTex,
      metalness: 0.45,
      roughness: 0.65,
    }),
  );

  const intercoolerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: intercoolerTex,
      metalness: 0.8,
      roughness: 0.32,
      bumpMap: intercoolerTex,
      bumpScale: 0.01,
    }),
  );

  const headlightBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeef5ff,
      emissive: 0xd8ecff,
      emissiveIntensity: 2.6,
      roughness: 0.12,
    }),
  );

  const amberSignalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      roughness: 0.22,
    }),
  );

  const tailRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xe81f1f,
      emissiveIntensity: 1.85,
      roughness: 0.16,
    }),
  );

  const tailAmberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb45309,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      roughness: 0.18,
    }),
  );

  const underglowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d68ff,
      emissiveIntensity: 2.6,
      roughness: 0.2,
    }),
  );

  const underglowFloorMat = track(
    new THREE.MeshBasicMaterial({
      map: underglowPoolTex,
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );

  // =========================================================================
  // 1. CONTACT SHADOW & UNDERGLOW FLOOR PROJECTION
  // =========================================================================
  const contactShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.65, 5.4)),
    track(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    ),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.006;
  root.add(contactShadow);

  const underglowPool = new THREE.Mesh(track(new THREE.PlaneGeometry(2.85, 5.55)), underglowFloorMat);
  underglowPool.rotation.x = -Math.PI / 2;
  underglowPool.position.y = 0.012;
  root.add(underglowPool);

  const neonLightCenter = new THREE.PointLight(0x1f6eff, 2.5, 5.5, 1.8);
  neonLightCenter.position.set(0, 0.2, 0.0);
  root.add(neonLightCenter);

  const neonLightFront = new THREE.PointLight(0x1f6eff, 1.8, 4.4, 1.8);
  neonLightFront.position.set(0, 0.2, 2.15);
  root.add(neonLightFront);

  const neonLightRear = new THREE.PointLight(0x1f6eff, 1.8, 4.4, 1.8);
  neonLightRear.position.set(0, 0.2, -2.1);
  root.add(neonLightRear);

  const headlightFloorLeft = new THREE.SpotLight(0xe6f2ff, 3.8, 9.0, Math.PI / 6, 0.7, 1.5);
  headlightFloorLeft.position.set(0.62, 0.56, 2.26);
  headlightFloorLeft.target.position.set(0.55, 0.0, 6.2);
  root.add(headlightFloorLeft, headlightFloorLeft.target);

  const headlightFloorRight = new THREE.SpotLight(0xe6f2ff, 3.8, 9.0, Math.PI / 6, 0.7, 1.5);
  headlightFloorRight.position.set(-0.62, 0.56, 2.26);
  headlightFloorRight.target.position.set(-0.55, 0.0, 6.2);
  root.add(headlightFloorRight, headlightFloorRight.target);

  // =========================================================================
  // 2. PRIMARY BODY SHELL (Slightly recessed core + proud sculpted side skins)
  // =========================================================================
  const bodyHalfW = 0.87;
  const lowerShape = createLowerBodyShape(2.12, -2.18);

  // Core stopped short of front/rear fascia so all grilles, lights & decals sit cleanly proud!
  const coreGeo = track(
    new THREE.ExtrudeGeometry(lowerShape, {
      depth: bodyHalfW * 1.82,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 2,
      curveSegments: 18,
    }),
  );
  coreGeo.rotateY(-Math.PI / 2);
  coreGeo.translate(bodyHalfW * 0.91, 0, 0);
  coreGeo.computeVertexNormals();
  const coreMesh = new THREE.Mesh(coreGeo, silverPaintMat);
  coreMesh.castShadow = !isSoftwareGl;
  coreMesh.receiveShadow = !isSoftwareGl;
  bodyGroup.add(coreMesh);

  // Outer sculpted Left (+X) & Right (-X) livery skin panels (extended to full bumper length)
  const fullSideShape = createLowerBodyShape(2.26, -2.26);
  const buildSidePanel = (side: 1 | -1) => {
    const geo = track(
      new THREE.ExtrudeGeometry(fullSideShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.01,
        bevelSegments: 2,
        curveSegments: 20,
      }),
    );
    geo.rotateY(-Math.PI / 2);
    geo.translate(0.008, 0, 0);

    // Smoothly sculpted fender flare & tumblehome (no sharp jagged peaks!)
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const y = pos.getY(i);
      let x = pos.getX(i);

      const noseTaper = z > 1.72 ? ((z - 1.72) / 0.56) ** 2 * 0.075 : 0;
      const tailTaper = z < -1.78 ? ((-1.78 - z) / 0.50) ** 2 * 0.055 : 0;
      const frontDist = Math.abs(z - R34_SPECS.frontAxleZ);
      const rearDist = Math.abs(z - R34_SPECS.rearAxleZ);
      const fWeight = y < 0.78 ? Math.sin(Math.min(1, y / 0.78) * Math.PI * 0.5) : 0.4;
      const fFlare = frontDist < 0.48 ? Math.cos((frontDist / 0.48) * Math.PI * 0.5) ** 2 * 0.036 * fWeight : 0;
      const rFlare = rearDist < 0.52 ? Math.cos((rearDist / 0.52) * Math.PI * 0.5) ** 2 * 0.044 * fWeight : 0;
      const tumble = y > 0.72 ? ((y - 0.72) / 0.22) * 0.032 : 0;

      x += side * (bodyHalfW - noseTaper - tailTaper + fFlare + rFlare - tumble);
      pos.setX(i, x);
    }

    // Left (+X): flipU = true so canvas left = front (+Z) -> text reads left-to-right!
    applyPlanarSideUVs(geo, -2.26, 2.26, 0.13, 1.36, side === 1);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, side === 1 ? sideLeftMat : sideRightMat);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    return mesh;
  };

  bodyGroup.add(buildSidePanel(1));
  bodyGroup.add(buildSidePanel(-1));

  // Aggressive wide side skirts
  [-1, 1].forEach((side) => {
    const skirtGeo = track(new THREE.BoxGeometry(0.11, 0.088, 1.88));
    const skirt = new THREE.Mesh(skirtGeo, side === 1 ? sideLeftMat : sideRightMat);
    skirt.position.set(side * 0.878, 0.172, 0.0);
    const uv = skirtGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, 0.30 + uv.getX(i) * 0.38, uv.getY(i) * 0.09);
    }
    skirt.castShadow = !isSoftwareGl;
    bodyGroup.add(skirt);
  });

  // =========================================================================
  // 3. SCULPTED HOOD (OUTWARD +Y NORMALS -> Twin Blue Stripes & Sponsor Stack!)
  // =========================================================================
  const hoodStations = [
    { z: 2.22, w: 0.785, yEdge: 0.642, yMid: 0.668 },
    { z: 1.98, w: 0.835, yEdge: 0.702, yMid: 0.735 },
    { z: 1.56, w: 0.868, yEdge: 0.768, yMid: 0.810 },
    { z: 1.15, w: 0.862, yEdge: 0.824, yMid: 0.860 },
    { z: 0.87, w: 0.830, yEdge: 0.860, yMid: 0.880 },
  ].map((st) => {
    const pts: Array<[number, number]> = [];
    const cols = 14;
    for (let c = 0; c < cols; c++) {
      const t = c / (cols - 1); // 0 = -X (right), 1 = +X (left)
      const x = (t * 2 - 1) * st.w;
      const nx = Math.abs(t * 2 - 1);
      const bulge = nx < 0.36 ? (1 - nx / 0.36) * 0.012 : 0;
      const y = st.yMid - (st.yMid - st.yEdge) * nx * nx + bulge;
      pts.push([x, y]);
    }
    return { z: st.z, points: pts };
  });
  const hoodGeo = track(buildLoftedSurface(hoodStations, true));
  const hoodMesh = new THREE.Mesh(hoodGeo, hoodMat);
  hoodMesh.castShadow = !isSoftwareGl;
  hoodMesh.receiveShadow = !isSoftwareGl;
  bodyGroup.add(hoodMesh);

  // Dark inner wheel well liners
  const wellPositions = getWheelPositions();
  Object.values(wellPositions).forEach((wp) => {
    const linerGeo = track(new THREE.CylinderGeometry(0.388, 0.388, 0.38, 22, 1, true, 0, Math.PI));
    linerGeo.rotateZ(Math.PI / 2);
    const liner = new THREE.Mesh(linerGeo, underbodyMat);
    liner.position.set(wp.x - wp.side * 0.04, wp.y + 0.01, wp.z);
    liner.material.side = THREE.BackSide;
    bodyGroup.add(liner);

    const backDisc = new THREE.Mesh(track(new THREE.CircleGeometry(0.388, 20)), underbodyMat);
    backDisc.rotation.y = wp.side === 1 ? Math.PI / 2 : -Math.PI / 2;
    backDisc.position.set(wp.x - wp.side * 0.22, wp.y, wp.z);
    bodyGroup.add(backDisc);
  });

  // =========================================================================
  // 4. C-WEST FRONT BUMPER (Proud in front of core at z = 2.13..2.34!)
  // =========================================================================
  const frontFascia = new THREE.Group();
  frontFascia.name = 'Front_Fascia';
  bodyGroup.add(frontFascia);

  // Full dark recessed radiator / intercooler backing box
  const noseBacking = new THREE.Mesh(track(new THREE.BoxGeometry(1.56, 0.44, 0.14)), underbodyMat);
  noseBacking.position.set(0, 0.38, 2.12);
  frontFascia.add(noseBacking);

  // Upper striped bridge between grille & intercooler
  const noseBridge = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.135, 0.12)), bridgeMat);
  noseBridge.position.set(0, 0.475, 2.235);
  frontFascia.add(noseBridge);

  // Wide lower aggressive C-West chin lip sticking forward with MoTeC decal
  const lowerLip = new THREE.Mesh(track(new THREE.BoxGeometry(1.76, 0.072, 0.21)), lipMat);
  lowerLip.position.set(0, 0.165, 2.265);
  frontFascia.add(lowerLip);

  // Front chin splitter thin edge strip
  const chinEdge = new THREE.Mesh(track(new THREE.BoxGeometry(1.78, 0.022, 0.23)), silverPaintMat);
  chinEdge.position.set(0, 0.132, 2.275);
  frontFascia.add(chinEdge);

  // Bumper side cheek frames around FMIC mouth
  [-1, 1].forEach((side) => {
    const outerPillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.42, 0.14)), silverPaintMat);
    outerPillar.position.set(side * 0.78, 0.36, 2.19);
    outerPillar.rotation.y = -side * 0.16;
    frontFascia.add(outerPillar);

    const innerDivider = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.33, 0.13)), silverPaintMat);
    innerDivider.position.set(side * 0.44, 0.34, 2.22);
    innerDivider.rotation.y = -side * 0.08;
    frontFascia.add(innerDivider);

    const upperCheek = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.145, 0.13)), silverPaintMat);
    upperCheek.position.set(side * 0.62, 0.47, 2.21);
    upperCheek.rotation.y = -side * 0.14;
    frontFascia.add(upperCheek);

    // Side brake/intercooler duct honeycomb mesh + visible stainless pipe
    const ductBack = new THREE.Mesh(track(new THREE.PlaneGeometry(0.24, 0.15)), grilleMat);
    ductBack.position.set(side * 0.60, 0.285, 2.195);
    ductBack.rotation.y = -side * 0.14;
    frontFascia.add(ductBack);

    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.38, 0.28, 2.18),
      new THREE.Vector3(side * 0.56, 0.28, 2.255),
      new THREE.Vector3(side * 0.66, 0.31, 2.16),
    ]);
    const pipe = new THREE.Mesh(track(new THREE.TubeGeometry(pipeCurve, 12, 0.036, 10, false)), aluminumMat);
    frontFascia.add(pipe);

    // Recessed amber corner turn signal lens
    const signalHousing = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.072, 0.036)), darkTrimMat);
    signalHousing.position.set(side * 0.66, 0.455, 2.262);
    signalHousing.rotation.y = -side * 0.16;
    frontFascia.add(signalHousing);

    const signalLens = new THREE.Mesh(track(new THREE.BoxGeometry(0.125, 0.052, 0.028)), amberSignalMat);
    signalLens.position.set(side * 0.66, 0.455, 2.275);
    signalLens.rotation.y = -side * 0.16;
    frontFascia.add(signalLens);
  });

  // Prominent Front-Mount Intercooler (FMIC) Core sitting cleanly proud inside central mouth
  const fmicCore = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.225, 0.07)), intercoolerMat);
  fmicCore.position.set(0, 0.305, 2.225);
  frontFascia.add(fmicCore);

  // Iconic oval oil-cooler guard frame centered on FMIC
  const fmicOval = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.013, 8, 26)), aluminumMat);
  fmicOval.scale.set(2.15, 0.58, 1);
  fmicOval.position.set(0, 0.295, 2.272);
  frontFascia.add(fmicOval);

  // Small black tow / sensor knob below intercooler
  const towKnob = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 12)), darkTrimMat);
  towKnob.rotation.x = Math.PI / 2;
  towKnob.position.set(0, 0.215, 2.285);
  frontFascia.add(towKnob);

  // Upper honeycomb mesh grille + iconic Red GT-R emblem
  const upperGrille = new THREE.Mesh(track(new THREE.BoxGeometry(0.78, 0.105, 0.06)), grilleMat);
  upperGrille.position.set(0, 0.59, 2.225);
  frontFascia.add(upperGrille);

  const gtrBadge = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.105, 0.074, 0.02)),
    track(new THREE.MeshStandardMaterial({ map: gtrBadgeTex, metalness: 0.35, roughness: 0.32 })),
  );
  gtrBadge.position.set(0, 0.59, 2.265);
  frontFascia.add(gtrBadge);

  // Dark smoked R34 wrap-around Headlight assemblies with visible xenon projectors
  [-1, 1].forEach((side) => {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * 0.60, 0.59, 2.19);
    hlGroup.rotation.y = -side * 0.22;
    hlGroup.rotation.x = 0.08;

    const housing = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.115, 0.13)), darkTrimMat);
    hlGroup.add(housing);

    // Chrome inner projector ring + xenon bulb
    const projOuter = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 18)), chromeMat);
    projOuter.rotation.x = Math.PI / 2;
    projOuter.position.set(-side * 0.085, 0.0, 0.055);
    hlGroup.add(projOuter);

    const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.029, 14, 14)), headlightBulbMat);
    bulb.position.set(-side * 0.085, 0.0, 0.068);
    hlGroup.add(bulb);

    const bulbSecondary = new THREE.Mesh(track(new THREE.SphereGeometry(0.022, 12, 12)), headlightBulbMat);
    bulbSecondary.position.set(side * 0.085, 0.0, 0.064);
    hlGroup.add(bulbSecondary);

    const lens = new THREE.Mesh(track(new THREE.BoxGeometry(0.43, 0.12, 0.018)), headlightLensMat);
    lens.position.z = 0.075;
    hlGroup.add(lens);

    frontFascia.add(hlGroup);
  });

  // =========================================================================
  // 5. CABIN GREENHOUSE, DARK SMOKED GLASS, ROOF, PILLARS & MIRRORS
  // =========================================================================
  const cabinGroup = new THREE.Group();
  cabinGroup.name = 'Cabin_Greenhouse';
  bodyGroup.add(cabinGroup);

  const cabinShape = createCabinSideShape();
  const cabinGeo = track(
    new THREE.ExtrudeGeometry(cabinShape, {
      depth: 1.38,
      bevelEnabled: true,
      bevelThickness: 0.075,
      bevelSize: 0.026,
      bevelSegments: 3,
      curveSegments: 18,
    }),
  );
  cabinGeo.rotateY(-Math.PI / 2);
  cabinGeo.translate(0.69, 0, 0);

  const cabPos = cabinGeo.attributes.position;
  for (let i = 0; i < cabPos.count; i++) {
    const y = cabPos.getY(i);
    if (y > 0.86) {
      const t = Math.min(1, (y - 0.86) / 0.48);
      cabPos.setX(i, cabPos.getX(i) * (1 - t * 0.19));
    }
  }
  cabinGeo.computeVertexNormals();
  const cabinGlassMesh = new THREE.Mesh(cabinGeo, smokedGlassMat);
  cabinGlassMesh.castShadow = !isSoftwareGl;
  cabinGroup.add(cabinGlassMesh);

  // Silver metallic roof cap (outward +Y normals!)
  const roofStations = [
    { z: 0.25, w: 0.59, yEdge: 1.320, yMid: 1.350 },
    { z: -0.05, w: 0.60, yEdge: 1.340, yMid: 1.372 },
    { z: -0.45, w: 0.59, yEdge: 1.328, yMid: 1.360 },
    { z: -0.78, w: 0.56, yEdge: 1.260, yMid: 1.292 },
  ].map((st) => {
    const pts: Array<[number, number]> = [];
    for (let c = 0; c < 12; c++) {
      const t = c / 11;
      const x = (t * 2 - 1) * st.w;
      const nx = Math.abs(t * 2 - 1);
      pts.push([x, st.yMid - (st.yMid - st.yEdge) * nx * nx]);
    }
    return { z: st.z, points: pts };
  });
  const roofCap = new THREE.Mesh(track(buildLoftedSurface(roofStations, true)), silverPaintMat);
  roofCap.material.side = THREE.DoubleSide;
  roofCap.castShadow = !isSoftwareGl;
  roofCap.receiveShadow = !isSoftwareGl;
  cabinGroup.add(roofCap);

  // Pillars, mirrors, door handles & side repeaters
  [-1, 1].forEach((side) => {
    const bPillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.44, 0.068)), darkTrimMat);
    bPillar.position.set(side * 0.68, 1.09, -0.22);
    bPillar.rotation.z = side * 0.31;
    cabinGroup.add(bPillar);

    const aCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.74, 0.86, 0.86),
      new THREE.Vector3(side * 0.60, 1.315, 0.25),
    ]);
    cabinGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(aCurve, 6, 0.036, 8, false)), silverPaintMat));

    const cCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.59, 1.30, -0.58),
      new THREE.Vector3(side * 0.74, 0.90, -1.44),
    ]);
    cabinGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(cCurve, 8, 0.056, 8, false)), silverPaintMat));

    // Aerodynamic wing mirrors
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(side * 0.82, 0.89, 0.54);
    const stalk = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.04, 0.08)), silverPaintMat);
    stalk.position.set(side * 0.03, -0.01, -0.02);
    stalk.rotation.z = side * 0.28;
    mirrorGroup.add(stalk);

    const housing = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.095, 0.13)), silverPaintMat);
    housing.position.set(side * 0.105, 0.03, -0.03);
    housing.rotation.y = -side * 0.22;
    mirrorGroup.add(housing);

    const mirrorGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(0.13, 0.075)), chromeMat);
    mirrorGlass.position.set(side * 0.105, 0.03, -0.096);
    mirrorGlass.rotation.y = Math.PI - side * 0.22;
    mirrorGroup.add(mirrorGlass);
    cabinGroup.add(mirrorGroup);

    const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.034, 0.15)), silverPaintMat);
    handle.position.set(side * 0.878, 0.76, -0.34);
    cabinGroup.add(handle);

    const repeater = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, 0.024, 0.062)), darkTrimMat);
    repeater.position.set(side * 0.89, 0.61, 0.88);
    cabinGroup.add(repeater);
  });

  // Subtle dark interior silhouette visible through glass
  const interiorGroup = new THREE.Group();
  [-0.31, 0.31].forEach((sx) => {
    const seatBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.56, 0.12)), underbodyMat);
    seatBack.position.set(sx, 0.82, -0.18);
    seatBack.rotation.x = -0.24;
    interiorGroup.add(seatBack);
  });
  const dash = new THREE.Mesh(track(new THREE.BoxGeometry(1.24, 0.22, 0.36)), underbodyMat);
  dash.position.set(0, 0.78, 0.56);
  interiorGroup.add(dash);
  cabinGroup.add(interiorGroup);

  // Windshield wipers
  [-0.24, 0.28].forEach((wx) => {
    const wiper = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.016, 0.022)), darkTrimMat);
    wiper.position.set(wx, 0.868, 0.84);
    wiper.rotation.y = 0.18;
    cabinGroup.add(wiper);
  });
  const rearWiper = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.016, 0.022)), darkTrimMat);
  rearWiper.position.set(-0.14, 0.96, -1.36);
  rearWiper.rotation.y = -0.2;
  cabinGroup.add(rearWiper);

  // =========================================================================
  // 6. REAR FASCIA (Proud behind core at z = -2.20..-2.32!)
  // =========================================================================
  const rearGroup = new THREE.Group();
  rearGroup.name = 'Rear_Fascia';
  bodyGroup.add(rearGroup);

  // Sculpted rear upper panel backing
  const rearUpperPanel = new THREE.Mesh(track(new THREE.BoxGeometry(1.68, 0.34, 0.09)), silverPaintMat);
  rearUpperPanel.position.set(0, 0.71, -2.20);
  rearGroup.add(rearUpperPanel);

  // Sculpted rear bumper step sticking rearward
  const rearBumper = new THREE.Mesh(track(new THREE.BoxGeometry(1.74, 0.34, 0.12)), silverPaintMat);
  rearBumper.position.set(0, 0.36, -2.23);
  rearGroup.add(rearBumper);

  // Classic R34 Quad Round Skyline Taillights
  const createTailLamp = (x: number, outerRadius: number, isInner: boolean) => {
    const lamp = new THREE.Group();
    lamp.position.set(x, 0.72, -2.252);

    const bezel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(outerRadius + 0.013, outerRadius + 0.013, 0.036, 26)),
      darkTrimMat,
    );
    bezel.rotation.x = Math.PI / 2;
    lamp.add(bezel);

    const outerRing = new THREE.Mesh(
      track(new THREE.RingGeometry(outerRadius * 0.56, outerRadius, 26)),
      tailRedMat,
    );
    outerRing.rotation.y = Math.PI;
    outerRing.position.z = -0.02;
    lamp.add(outerRing);

    const centerDisc = new THREE.Mesh(
      track(new THREE.CircleGeometry(outerRadius * 0.56, 22)),
      isInner ? tailAmberMat : tailRedMat,
    );
    centerDisc.rotation.y = Math.PI;
    centerDisc.position.z = -0.02;
    lamp.add(centerDisc);

    return lamp;
  };

  rearGroup.add(createTailLamp(0.66, 0.105, false));
  rearGroup.add(createTailLamp(0.44, 0.076, true));
  rearGroup.add(createTailLamp(-0.44, 0.076, true));
  rearGroup.add(createTailLamp(-0.66, 0.105, false));

  // Elevated center third brake light bar
  const chmsl = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.024, 0.02)), tailRedMat);
  chmsl.position.set(0, 0.855, -2.252);
  rearGroup.add(chmsl);

  // Trunk keyhole on right side (-X)
  const keyhole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 12)), darkTrimMat);
  keyhole.rotation.x = Math.PI / 2;
  keyhole.position.set(-0.29, 0.72, -2.25);
  rearGroup.add(keyhole);

  // TOYO TIRES decal proud on rear bumper shelf
  const toyoDecal = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.56, 0.088)),
    track(new THREE.MeshBasicMaterial({ map: toyoTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })),
  );
  toyoDecal.rotation.y = Math.PI;
  toyoDecal.position.set(0, 0.56, -2.256);
  rearGroup.add(toyoDecal);

  // Rear license plate + black vent (left +X) + red reflector (right -X)
  const plateMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, 0.16, 0.022)),
    track(new THREE.MeshStandardMaterial({ map: rearPlateTex, metalness: 0.25, roughness: 0.42 })),
  );
  plateMesh.position.set(0, 0.365, -2.298);
  rearGroup.add(plateMesh);

  const rearBlackVent = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.072, 0.022)), darkTrimMat);
  rearBlackVent.position.set(0.29, 0.395, -2.298);
  rearGroup.add(rearBlackVent);

  const rearRedReflector = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.072, 0.022)), tailRedMat);
  rearRedReflector.position.set(-0.29, 0.395, -2.298);
  rearGroup.add(rearRedReflector);

  // Large Single Titanium Cannon Exhaust on rear left (+X) with deep dark bore & thick lip
  const exhaustGroup = new THREE.Group();
  exhaustGroup.position.set(0.50, 0.20, -2.18);
  const mufflerCan = new THREE.Mesh(track(new THREE.CylinderGeometry(0.092, 0.092, 0.34, 24)), aluminumMat);
  mufflerCan.rotation.x = Math.PI / 2;
  mufflerCan.position.z = 0.06;
  exhaustGroup.add(mufflerCan);

  const tipOuterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd8dfe8,
      metalness: 0.96,
      roughness: 0.14,
      side: THREE.DoubleSide,
    }),
  );
  const tipOuter = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.074, 0.082, 0.24, 24, 1, true)),
    tipOuterMat,
  );
  tipOuter.rotation.x = Math.PI / 2;
  tipOuter.position.z = -0.18;
  exhaustGroup.add(tipOuter);

  const tipLipRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.074, 0.008, 10, 26)), chromeMat);
  tipLipRing.position.z = -0.30;
  exhaustGroup.add(tipLipRing);

  const tipInner = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.07, 22)),
    track(new THREE.MeshBasicMaterial({ color: 0x050608, side: THREE.DoubleSide })),
  );
  tipInner.position.z = -0.285;
  exhaustGroup.add(tipInner);
  rearGroup.add(exhaustGroup);

  // --- Iconic Massive Blue GT Rear Wing ---
  const wingGroup = new THREE.Group();
  wingGroup.name = 'GT_Rear_Wing';
  wingGroup.position.set(0, 0.895, -2.02);
  bodyGroup.add(wingGroup);

  [-0.24, 0.24].forEach((ux) => {
    const basePlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.02, 0.22)), darkTrimMat);
    basePlate.position.set(ux, 0.0, 0.02);
    wingGroup.add(basePlate);

    const uprightShape = new THREE.Shape();
    uprightShape.moveTo(0, 0);
    uprightShape.lineTo(0.18, 0);
    uprightShape.lineTo(0.08, 0.29);
    uprightShape.lineTo(-0.08, 0.29);
    uprightShape.closePath();

    const upGeo = track(
      new THREE.ExtrudeGeometry(uprightShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.005,
        bevelSegments: 2,
      }),
    );
    upGeo.rotateY(Math.PI / 2);
    const upright = new THREE.Mesh(upGeo, darkTrimMat);
    upright.position.set(ux - 0.012, 0.005, 0.08);
    upright.castShadow = !isSoftwareGl;
    wingGroup.add(upright);
  });

  const wingBrace = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.02, 0.03)), darkTrimMat);
  wingBrace.position.set(0, 0.02, -0.02);
  wingGroup.add(wingBrace);

  const airfoil = new THREE.Shape();
  airfoil.moveTo(-0.19, 0.03);
  airfoil.quadraticCurveTo(-0.02, -0.025, 0.17, 0.0);
  airfoil.quadraticCurveTo(-0.02, 0.025, -0.19, 0.052);
  airfoil.closePath();

  const bladeGeo = track(
    new THREE.ExtrudeGeometry(airfoil, {
      depth: 1.88,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    }),
  );
  bladeGeo.rotateY(Math.PI / 2);
  bladeGeo.translate(-0.94, 0, 0);
  const blade = new THREE.Mesh(bladeGeo, blueWingMat);
  blade.position.set(0, 0.295, -0.06);
  blade.rotation.x = -0.12;
  blade.castShadow = !isSoftwareGl;
  wingGroup.add(blade);

  const endShape = new THREE.Shape();
  endShape.moveTo(-0.26, 0.08);
  endShape.lineTo(0.22, 0.0);
  endShape.lineTo(0.18, -0.16);
  endShape.lineTo(-0.16, -0.11);
  endShape.closePath();

  [-0.955, 0.955].forEach((ex, idx) => {
    const eGeo = track(
      new THREE.ExtrudeGeometry(endShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
      }),
    );
    eGeo.rotateY(Math.PI / 2);
    applyPlanarSideUVs(eGeo, -0.26, 0.22, -0.16, 0.08, idx === 1);
    const ep = new THREE.Mesh(eGeo, blueWingMat);
    ep.position.set(ex - 0.008, 0.30, -0.05);
    ep.castShadow = !isSoftwareGl;
    wingGroup.add(ep);

    // Outer graphic decal plate only on outward-facing side so text never mirrors on the inside!
    const decalShape = new THREE.PlaneGeometry(0.42, 0.20);
    const decalMesh = new THREE.Mesh(decalShape, wingEndMat);
    const sideSign = idx === 1 ? 1 : -1;
    decalMesh.rotation.y = sideSign === 1 ? Math.PI / 2 : -Math.PI / 2;
    decalMesh.position.set(ex + sideSign * 0.013, 0.27, -0.05);
    wingGroup.add(decalMesh);
  });

  // =========================================================================
  // 7. UNDERBODY, SUSPENSION ARMS & SEGMENTED BLUE NEON UNDERGLOW
  // =========================================================================
  const chassisPan = new THREE.Mesh(track(new THREE.BoxGeometry(1.52, 0.04, 3.85)), underbodyMat);
  chassisPan.position.set(0, 0.145, 0.0);
  bodyGroup.add(chassisPan);

  const exhaustRoute = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, 0.15, 0.7),
    new THREE.Vector3(0.18, 0.15, -0.5),
    new THREE.Vector3(0.45, 0.16, -1.45),
    new THREE.Vector3(0.50, 0.18, -1.96),
  ]);
  bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(exhaustRoute, 14, 0.036, 8, false)), aluminumMat));

  Object.values(wellPositions).forEach((wp) => {
    [-0.12, 0.12].forEach((zOff) => {
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(wp.side * 0.32, 0.21, wp.z + zOff * 1.4),
        new THREE.Vector3(wp.x - wp.side * 0.08, 0.24, wp.z + zOff * 0.3),
      ]);
      bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(armCurve, 4, 0.016, 6, false)), darkTrimMat));
    });
  });

  const addNeonBar = (x: number, y: number, z: number, lenX: number, lenZ: number, rotY = 0) => {
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(lenX, 0.02, lenZ)), underglowMat);
    bar.position.set(x, y, z);
    bar.rotation.y = rotY;
    bodyGroup.add(bar);
  };

  addNeonBar(0, 0.126, 2.08, 0.88, 0.028);
  [-0.81, 0.81].forEach((sx) => {
    [-0.62, 0.0, 0.62].forEach((sz) => {
      addNeonBar(sx, 0.126, sz, 0.028, 0.48);
    });
  });
  [-0.28, 0, 0.28].forEach((rx) => addNeonBar(rx, 0.16, -2.295, 0.22, 0.022));
  addNeonBar(0.56, 0.132, -2.08, 0.34, 0.024, 0.42);
  addNeonBar(-0.56, 0.132, -2.08, 0.34, 0.024, -0.42);

  // =========================================================================
  // 8. 4 PRECISION WHEEL, 6-SPOKE RIM, ROTOR & RED BREMBO CALIPER ASSEMBLIES
  // =========================================================================
  const steeringPivots: THREE.Object3D[] = [];
  const rollingPivots: THREE.Object3D[] = [];

  const buildWheelAssembly = (
    name: string,
    x: number,
    y: number,
    z: number,
    width: number,
    side: 1 | -1,
    isFront: boolean,
  ) => {
    const steerPivot = new THREE.Group();
    steerPivot.name = `${name}_SteerPivot`;
    steerPivot.position.set(x, y, z);
    root.add(steerPivot);

    if (isFront) {
      steeringPivots.push(steerPivot);
    }

    // Non-rolling steering knuckle carrying the bright RED BREMBO caliper (visible behind spokes!)
    const hw = width * 0.5;
    const caliper = new THREE.Group();
    caliper.position.set(side * (hw * 0.22), 0.0, 0);
    const caliperBody = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.088, isFront ? 0.19 : 0.145, isFront ? 0.115 : 0.092)),
      bremboRedMat,
    );
    caliperBody.position.set(0, 0.04, isFront ? -0.145 : 0.14);
    caliperBody.rotation.x = isFront ? -0.26 : 0.26;
    caliper.add(caliperBody);

    const caliperAccent = new THREE.Mesh(track(new THREE.BoxGeometry(0.094, 0.05, 0.02)), chromeMat);
    caliperAccent.position.set(side * 0.012, 0.04, isFront ? -0.145 : 0.14);
    caliperAccent.rotation.x = isFront ? -0.26 : 0.26;
    caliper.add(caliperAccent);
    steerPivot.add(caliper);

    // Rolling pivot (spins around local X axis!)
    const rollPivot = new THREE.Group();
    rollPivot.name = `${name}_RollPivot`;
    steerPivot.add(rollPivot);
    rollingPivots.push(rollPivot);

    const rOut = R34_SPECS.wheelRadius;
    const rRim = 0.244;
    const tirePts = [
      new THREE.Vector2(rRim, -hw * 0.9),
      new THREE.Vector2(rRim + 0.03, -hw),
      new THREE.Vector2(rOut - 0.018, -hw * 0.98),
      new THREE.Vector2(rOut, -hw * 0.8),
      new THREE.Vector2(rOut, hw * 0.8),
      new THREE.Vector2(rOut - 0.018, hw * 0.98),
      new THREE.Vector2(rRim + 0.03, hw),
      new THREE.Vector2(rRim, hw * 0.9),
    ];
    const tireGeo = track(new THREE.LatheGeometry(tirePts, 36));
    tireGeo.rotateZ(Math.PI / 2);
    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = !isSoftwareGl;
    tireMesh.receiveShadow = !isSoftwareGl;
    rollPivot.add(tireMesh);

    // Stepped deep-dish polished outer chrome barrel lip
    const barrelPts = [
      new THREE.Vector2(rRim - 0.024, -hw * 0.84),
      new THREE.Vector2(rRim + 0.004, -hw * 0.84),
      new THREE.Vector2(rRim + 0.006, hw * 0.88),
      new THREE.Vector2(rRim - 0.022, hw * 0.88),
      new THREE.Vector2(rRim - 0.026, hw * 0.56),
      new THREE.Vector2(rRim - 0.032, hw * 0.42),
    ];
    const barrelGeo = track(new THREE.LatheGeometry(barrelPts, 36));
    barrelGeo.rotateZ(side === 1 ? -Math.PI / 2 : Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, chromeMat);
    rollPivot.add(barrel);

    // OPEN-ENDED recessed inner wheel barrel (never blocks spokes, rotor, or caliper!)
    const drumGeo = track(new THREE.CylinderGeometry(rRim - 0.024, rRim - 0.024, width * 0.78, 28, 1, true));
    drumGeo.rotateZ(Math.PI / 2);
    const drumMat = track(new THREE.MeshStandardMaterial({ color: 0x161a21, metalness: 0.5, roughness: 0.55, side: THREE.BackSide }));
    rollPivot.add(new THREE.Mesh(drumGeo, drumMat));

    // Perimeter rim rivets (18 bolts around polished lip)
    const rivetGeo = track(new THREE.CylinderGeometry(0.006, 0.006, 0.014, 6));
    rivetGeo.rotateZ(Math.PI / 2);
    const rivets = new THREE.InstancedMesh(rivetGeo, aluminumMat, 18);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      dummy.position.set(side * (hw * 0.76), Math.cos(a) * (rRim - 0.022), Math.sin(a) * (rRim - 0.022));
      dummy.updateMatrix();
      rivets.setMatrixAt(i, dummy.matrix);
    }
    rivets.computeBoundingSphere();
    rollPivot.add(rivets);

    // 6 crisp gunmetal spokes sitting proudly in front of brake rotor & caliper!
    const spokeGeo = track(new THREE.BoxGeometry(0.028, 0.195, 0.042));
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2 + 0.2;
      const spokeGroup = new THREE.Group();
      spokeGroup.rotation.x = a;
      const spoke = new THREE.Mesh(spokeGeo, gunmetalRimMat);
      spoke.position.set(side * (hw * 0.58), 0.125, 0);
      spoke.rotation.z = side * 0.14;
      spokeGroup.add(spoke);
      rollPivot.add(spokeGroup);
    }

    // Center hub + chrome cap + 5 lug nuts
    const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.068, 0.072, 0.055, 20)), gunmetalRimMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.x = side * (hw * 0.56);
    rollPivot.add(hub);

    const centerCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 0.062, 16)), chromeMat);
    centerCap.rotation.z = Math.PI / 2;
    centerCap.position.x = side * (hw * 0.60);
    rollPivot.add(centerCap);

    for (let l = 0; l < 5; l++) {
      const a = (l / 5) * Math.PI * 2;
      const lug = new THREE.Mesh(track(new THREE.CylinderGeometry(0.009, 0.009, 0.026, 6)), chromeMat);
      lug.rotation.z = Math.PI / 2;
      lug.position.set(side * (hw * 0.68), Math.cos(a) * 0.048, Math.sin(a) * 0.048);
      rollPivot.add(lug);
    }

    // Ventilated cross-drilled brake rotor spinning behind spokes
    const rotorR = isFront ? 0.195 : 0.172;
    const rotorGeo = track(new THREE.CylinderGeometry(rotorR, rotorR, 0.024, 30));
    rotorGeo.rotateZ(Math.PI / 2);
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = side * (hw * 0.14);
    rollPivot.add(rotor);
  };

  buildWheelAssembly(
    'Wheel_FL',
    wellPositions.frontLeft.x,
    wellPositions.frontLeft.y,
    wellPositions.frontLeft.z,
    R34_SPECS.wheelWidthFront,
    1,
    true,
  );
  buildWheelAssembly(
    'Wheel_FR',
    wellPositions.frontRight.x,
    wellPositions.frontRight.y,
    wellPositions.frontRight.z,
    R34_SPECS.wheelWidthFront,
    -1,
    true,
  );
  buildWheelAssembly(
    'Wheel_RL',
    wellPositions.rearLeft.x,
    wellPositions.rearLeft.y,
    wellPositions.rearLeft.z,
    R34_SPECS.wheelWidthRear,
    1,
    false,
  );
  buildWheelAssembly(
    'Wheel_RR',
    wellPositions.rearRight.x,
    wellPositions.rearRight.y,
    wellPositions.rearRight.z,
    R34_SPECS.wheelWidthRear,
    -1,
    false,
  );

  // =========================================================================
  // PUBLIC RIG CONTROLS
  // =========================================================================
  const setHeadlights = (on: boolean) => {
    headlightBulbMat.emissiveIntensity = on ? 2.8 : 0.0;
    amberSignalMat.emissiveIntensity = on ? 0.98 : 0.05;
    tailRedMat.emissiveIntensity = on ? 2.15 : 0.14;
    tailAmberMat.emissiveIntensity = on ? 1.05 : 0.08;
    headlightFloorLeft.intensity = on ? 4.4 : 0.0;
    headlightFloorRight.intensity = on ? 4.4 : 0.0;
  };

  const setUnderglow = (intensity: number) => {
    const active = intensity > 0.01;
    underglowMat.emissiveIntensity = active ? 1.4 + intensity * 2.2 : 0.0;
    underglowMat.color.setHex(active ? 0x3b82f6 : 0x162238);
    underglowFloorMat.opacity = active ? Math.min(0.82, intensity * 0.56) : 0.0;
    neonLightCenter.intensity = active ? intensity * 3.1 : 0.0;
    neonLightFront.intensity = active ? intensity * 2.1 : 0.0;
    neonLightRear.intensity = active ? intensity * 2.1 : 0.0;
  };

  const setSteeringDeg = (deg: number) => {
    const rad = degToRad(deg);
    steeringPivots.forEach((p) => {
      p.rotation.y = rad;
    });
  };

  const spinWheels = (deltaRad: number) => {
    rollingPivots.forEach((p) => {
      p.rotation.x += deltaRad;
    });
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return {
    root,
    bodyGroup,
    steeringPivots,
    rollingPivots,
    setHeadlights,
    setUnderglow,
    setSteeringDeg,
    spinWheels,
    dispose,
  };
}
