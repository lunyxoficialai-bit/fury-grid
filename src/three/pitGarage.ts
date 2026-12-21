import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { EnvironmentMode } from '../types/showroom';
import { createGarageFloorTextures } from './textures';

export interface PitGarageRig {
  group: THREE.Group;
  setEnvironment: (mode: EnvironmentMode) => void;
  dispose: () => void;
}

export function createPitGarage(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  onAssetLoaded?: () => void,
): PitGarageRig {
  const group = new THREE.Group();
  group.name = 'Pit_Lane_Garage';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const { map: floorMap, roughnessMap: floorRoughMap } = createGarageFloorTextures(maxAnisotropy);
  track(floorMap);
  track(floorRoughMap);

  // Darker moody polished concrete matching reference photo image_b25d3b0f.png
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorMap,
      roughnessMap: floorRoughMap,
      roughness: 0.28,
      metalness: 0.22,
      envMapIntensity: 0.72,
    }),
  );

  const concreteWallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x353c46,
      roughness: 0.86,
      metalness: 0.08,
    }),
  );

  const darkCeilingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x191d24,
      roughness: 0.92,
      metalness: 0.12,
    }),
  );

  const metalTrackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x141820,
      roughness: 0.45,
      metalness: 0.78,
    }),
  );

  const doorPanelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6f7784,
      roughness: 0.62,
      metalness: 0.25,
    }),
  );

  const stripTubeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f8ff,
      emissive: 0xe6f2ff,
      emissiveIntensity: 2.3,
      roughness: 0.18,
    }),
  );

  const vistaMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x7b8899,
      fog: false,
      side: THREE.DoubleSide,
    }),
  );

  const loader = new THREE.TextureLoader();
  const refTexture = loader.load('/assets/aistudio/image_b25d3b0f.png', (loadedTex) => {
    loadedTex.colorSpace = THREE.SRGBColorSpace;
    loadedTex.anisotropy = maxAnisotropy;
    vistaMat.map = loadedTex;
    vistaMat.color.setHex(0xbec8d6);
    vistaMat.needsUpdate = true;
    onAssetLoaded?.();
  });
  track(refTexture);

  // --- Polished Concrete Floor ---
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(36, 34)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = !isSoftwareGl;
  group.add(floor);

  // Subtle turntable hairline ring framing the R34
  const ring = new THREE.Mesh(
    track(new THREE.RingGeometry(2.74, 2.78, 72)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x3b82f6,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    ),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.004;
  group.add(ring);

  const widthX = 24;
  const depthZ = 18;
  const heightY = 5.4;

  // Ceiling slab
  const ceiling = new THREE.Mesh(track(new THREE.PlaneGeometry(widthX + 4, depthZ + 4)), darkCeilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = heightY;
  group.add(ceiling);

  // Overhead structural beams
  [-4.5, 0.0, 4.5].forEach((bz) => {
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(widthX + 2, 0.45, 0.55)), concreteWallMat);
    beam.position.set(0, heightY - 0.22, bz);
    group.add(beam);
  });

  // Back solid wall (-Z), Left wall (+X), Far front wall (+Z)
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(widthX, heightY, 0.5)), concreteWallMat);
  backWall.position.set(0, heightY / 2, -depthZ / 2);
  backWall.receiveShadow = !isSoftwareGl;
  group.add(backWall);

  const sideWallLeft = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, heightY, depthZ)), concreteWallMat);
  sideWallLeft.position.set(widthX / 2, heightY / 2, 0);
  group.add(sideWallLeft);

  const frontWall = new THREE.Mesh(track(new THREE.BoxGeometry(widthX, heightY, 0.5)), concreteWallMat);
  frontWall.position.set(0, heightY / 2, depthZ / 2);
  group.add(frontWall);

  // --- 3 Open Roll-Up Pit-Lane Bays on -X side overlooking the track grandstands ---
  [-9.0, -3.1, 3.1, 9.0].forEach((pz) => {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, heightY, 1.05)), concreteWallMat);
    pillar.position.set(-widthX / 2 + 0.52, heightY / 2, pz);
    pillar.castShadow = !isSoftwareGl;
    pillar.receiveShadow = !isSoftwareGl;
    group.add(pillar);
  });

  const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, 1.35, depthZ)), concreteWallMat);
  lintel.position.set(-widthX / 2 + 0.52, heightY - 0.675, 0);
  group.add(lintel);

  // Suspended open sectional roll-up garage doors inside each bay
  [-6.05, 0.0, 6.05].forEach((bayZ) => {
    const doorGroup = new THREE.Group();
    doorGroup.position.set(-widthX / 2 + 2.85, 4.05, bayZ);

    doorGroup.add(new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.07, 4.85)), doorPanelMat));

    for (let s = -2.0; s <= 2.0; s += 0.66) {
      const slat = new THREE.Mesh(track(new THREE.BoxGeometry(4.22, 0.05, 0.045)), metalTrackMat);
      slat.position.set(0, -0.04, s);
      doorGroup.add(slat);
    }
    for (let r = -1.6; r <= 1.6; r += 1.05) {
      const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.05, 4.9)), metalTrackMat);
      rail.position.set(r, -0.04, 0);
      doorGroup.add(rail);
    }

    const opener = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.28, 0.34)), metalTrackMat);
    opener.position.set(2.05, -0.18, 0);
    doorGroup.add(opener);

    group.add(doorGroup);
  });

  // Wide curved/wrapped exterior pit-lane grandstand backdrop (zero black void peeking past bay edges!)
  const vistaBack = new THREE.Mesh(track(new THREE.PlaneGeometry(46, 12)), vistaMat);
  vistaBack.rotation.y = Math.PI / 2;
  vistaBack.position.set(-widthX / 2 - 4.2, 3.6, 0);
  group.add(vistaBack);

  // Side return backdrop wings sealing diagonal hero 3/4 view angle
  const vistaWingLeft = new THREE.Mesh(track(new THREE.PlaneGeometry(18, 12)), vistaMat);
  vistaWingLeft.position.set(-widthX / 2 + 3.0, 3.6, -depthZ / 2 - 4.0);
  group.add(vistaWingLeft);

  const vistaWingRight = new THREE.Mesh(track(new THREE.PlaneGeometry(18, 12)), vistaMat);
  vistaWingRight.rotation.y = Math.PI;
  vistaWingRight.position.set(-widthX / 2 + 3.0, 3.6, depthZ / 2 + 4.0);
  group.add(vistaWingRight);

  // Linear fluorescent ceiling fixtures matching reference perspective
  [-6.2, -2.1, 2.1, 6.2].forEach((fx) => {
    const housing = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.09, 10.5)), metalTrackMat);
    housing.position.set(fx, heightY - 0.56, 0);
    group.add(housing);

    const tube = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.045, 10.2)), stripTubeMat);
    tube.position.set(fx, heightY - 0.61, 0);
    group.add(tube);
  });

  // --- Balanced Studio Lighting Rig (dramatic moody automotive contrast) ---
  const hemiLight = new THREE.HemisphereLight(0xc8dcf8, 0x1e232b, 0.42);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.45);
  keyLight.position.set(-7.5, 9.0, 6.5);
  keyLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    const d = 4.6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x96bfff, 0.85);
  rimLight.position.set(6.5, 4.8, -6.5);
  scene.add(rimLight);

  const rectLights: THREE.RectAreaLight[] = [];
  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    const softbox1 = new THREE.RectAreaLight(0xf2f7ff, 2.8, 1.4, 9.5);
    softbox1.position.set(-2.1, heightY - 0.65, 0);
    softbox1.lookAt(-2.1, 0, 0);
    scene.add(softbox1);

    const softbox2 = new THREE.RectAreaLight(0xf2f7ff, 2.8, 1.4, 9.5);
    softbox2.position.set(2.1, heightY - 0.65, 0);
    softbox2.lookAt(2.1, 0, 0);
    scene.add(softbox2);

    const sideSoftbox = new THREE.RectAreaLight(0xdceaff, 1.8, 10.0, 3.2);
    sideSoftbox.position.set(-9.2, 2.2, 0);
    sideSoftbox.lookAt(0, 0.8, 0);
    scene.add(sideSoftbox);

    rectLights.push(softbox1, softbox2, sideSoftbox);
  }

  scene.add(group);

  const setEnvironment = (mode: EnvironmentMode) => {
    if (mode === 'day') {
      scene.background = new THREE.Color(0x1b2028);
      scene.fog = new THREE.FogExp2(0x1e242d, 0.02);
      hemiLight.color.setHex(0xc8dcf8);
      hemiLight.groundColor.setHex(0x1e232b);
      hemiLight.intensity = 0.44;
      keyLight.color.setHex(0xfff4e0);
      keyLight.intensity = 1.45;
      keyLight.position.set(-7.5, 9.0, 6.5);
      rimLight.color.setHex(0x96bfff);
      rimLight.intensity = 0.85;
      stripTubeMat.emissive.setHex(0xe6f2ff);
      stripTubeMat.emissiveIntensity = 2.3;
      vistaMat.color.setHex(0xbec8d6);
      rectLights.forEach((l) => (l.intensity = 2.6));
    } else if (mode === 'sunset') {
      scene.background = new THREE.Color(0x211815);
      scene.fog = new THREE.FogExp2(0x241a16, 0.024);
      hemiLight.color.setHex(0xffb578);
      hemiLight.groundColor.setHex(0x171a24);
      hemiLight.intensity = 0.42;
      keyLight.color.setHex(0xff9a45);
      keyLight.intensity = 1.85;
      keyLight.position.set(-10.0, 4.2, 5.2);
      rimLight.color.setHex(0x6b9eff);
      rimLight.intensity = 1.05;
      stripTubeMat.emissive.setHex(0xffdcba);
      stripTubeMat.emissiveIntensity = 1.7;
      vistaMat.color.setHex(0xd69672);
      rectLights.forEach((l) => (l.intensity = 1.9));
    } else {
      scene.background = new THREE.Color(0x090c12);
      scene.fog = new THREE.FogExp2(0x090c12, 0.032);
      hemiLight.color.setHex(0x4a70ad);
      hemiLight.groundColor.setHex(0x080a0e);
      hemiLight.intensity = 0.24;
      keyLight.color.setHex(0x8bb6ff);
      keyLight.intensity = 0.62;
      keyLight.position.set(-6.0, 8.2, 4.8);
      rimLight.color.setHex(0x3b82f6);
      rimLight.intensity = 0.92;
      stripTubeMat.emissive.setHex(0x8fb8ff);
      stripTubeMat.emissiveIntensity = 0.9;
      vistaMat.color.setHex(0x1c2536);
      rectLights.forEach((l) => (l.intensity = 0.95));
    }
  };

  setEnvironment('day');

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
    scene.remove(hemiLight, keyLight, rimLight, group);
    rectLights.forEach((l) => scene.remove(l));
  };

  return {
    group,
    setEnvironment,
    dispose,
  };
}
