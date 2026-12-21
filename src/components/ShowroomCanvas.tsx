import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeUnderglowIntensity, getCameraPreset } from '../core/carSpecs';
import type { VehicleModelId } from '../core/vehicleCatalog';
import type { ShowroomState } from '../types/showroom';
import { createPitGarage } from '../three/pitGarage';
import { createCatalogVehicleRig } from '../three/vehicleModels';
import type { VehicleRig } from '../three/vehicleModels';

interface ShowroomCanvasProps {
  state: ShowroomState;
  activeCarId: VehicleModelId;
  presetTrigger: number;
  onUserOrbitStart?: () => void;
}

const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function ShowroomCanvas({ state, activeCarId, presetTrigger, onUserOrbitStart }: ShowroomCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<ShowroomState>(state);
  const activeCarRef = useRef<VehicleModelId>(activeCarId);
  const onUserOrbitStartRef = useRef(onUserOrbitStart);
  const [contextError, setContextError] = useState<string | null>(null);

  const controlsApiRef = useRef<{
    applyState: (s: ShowroomState) => void;
    setActiveCar: (carId: VehicleModelId) => void;
    goToPreset: (id: ShowroomState['cameraPreset']) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    stateRef.current = state;
    onUserOrbitStartRef.current = onUserOrbitStart;
    controlsApiRef.current?.applyState(state);
    controlsApiRef.current?.requestRender();
  }, [state, onUserOrbitStart]);

  useEffect(() => {
    activeCarRef.current = activeCarId;
    controlsApiRef.current?.setActiveCar(activeCarId);
    controlsApiRef.current?.requestRender();
  }, [activeCarId]);

  useEffect(() => {
    if (presetTrigger > 0) {
      controlsApiRef.current?.goToPreset(stateRef.current.cameraPreset);
      controlsApiRef.current?.requestRender();
    }
  }, [presetTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setContextError('Não foi possível inicializar a renderização 3D WebGL neste navegador.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.90;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.position = 'relative';
    renderer.domElement.style.zIndex = '0';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextError('Contexto gráfico 3D perdido. Tentando restaurar...');
    };
    const handleContextRestored = () => {
      setContextError(null);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Camera initialized directly to active preset
    const initialPreset = getCameraPreset(stateRef.current.cameraPreset);
    const camera = new THREE.PerspectiveCamera(initialPreset.fov, width / height, 0.1, 80);
    camera.position.set(...initialPreset.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.enablePan = true;
    controls.panSpeed = 0.7;
    controls.rotateSpeed = 0.78;
    controls.zoomSpeed = 0.9;
    controls.minDistance = 1.65;
    controls.maxDistance = 11.2;
    controls.minPolarAngle = 0.06;
    // Allow low dramatic angles to admire neon underglow & suspension without dipping under floor
    controls.maxPolarAngle = Math.PI / 2 - 0.025;
    controls.autoRotate = stateRef.current.autoOrbit && !isSoftwareGl;
    controls.autoRotateSpeed = 0.95;
    controls.update();

    // Build Garage & Active Vehicle (exact R34 when skyline-r34 is active)
    const garage = createPitGarage(scene, maxAniso, isSoftwareGl, () => {
      if (!disposed) requestRender();
    });
    let car: VehicleRig = createCatalogVehicleRig(activeCarRef.current, maxAniso, isSoftwareGl);
    scene.add(car.root);

    // Pre-warm shaders once on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth camera preset transition state
    let transitionActive = false;
    let targetFov = initialPreset.fov;
    let currentSteering = stateRef.current.steeringAngle;
    let lastTimestamp = performance.now();

    const goToPreset = (id: ShowroomState['cameraPreset']) => {
      const p = getCameraPreset(id);
      _desiredPos.set(...p.position);
      _desiredTarget.set(...p.target);
      targetFov = p.fov;
      transitionActive = true;
    };

    const setActiveCar = (carId: VehicleModelId) => {
      if (car.modelId === carId) return;
      scene.remove(car.root);
      car.dispose();
      car = createCatalogVehicleRig(carId, maxAniso, isSoftwareGl);
      car.setHeadlights(stateRef.current.headlightsOn);
      car.setUnderglow(
        computeUnderglowIntensity(stateRef.current.underglowMode, stateRef.current.environmentMode),
      );
      scene.add(car.root);
    };

    const applyState = (s: ShowroomState) => {
      garage.setEnvironment(s.environmentMode);
      car.setHeadlights(s.headlightsOn);
      car.setUnderglow(computeUnderglowIntensity(s.underglowMode, s.environmentMode));
      controls.autoRotate = s.autoOrbit && !isSoftwareGl;
      if (isSoftwareGl) {
        car.setSteeringDeg(s.steeringAngle);
        currentSteering = s.steeringAngle;
      }
    };

    applyState(stateRef.current);

    // Coalesced render-on-demand + software-WebGL afterDraw pacing
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function needsContinuousFrame(dt: number): boolean {
      const s = stateRef.current;
      let keepGoing = false;

      if (transitionActive) {
        if (isSoftwareGl) {
          camera.position.copy(_desiredPos);
          controls.target.copy(_desiredTarget);
          camera.fov = targetFov;
          camera.updateProjectionMatrix();
          transitionActive = false;
        } else {
          const k = 5.2;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredPos.x, k, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredPos.y, k, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredPos.z, k, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, k, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, k, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, k, dt);
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, k, dt);
          camera.updateProjectionMatrix();
          if (
            camera.position.distanceTo(_desiredPos) < 0.015 &&
            controls.target.distanceTo(_desiredTarget) < 0.01 &&
            Math.abs(camera.fov - targetFov) < 0.05
          ) {
            camera.position.copy(_desiredPos);
            controls.target.copy(_desiredTarget);
            transitionActive = false;
          } else {
            keepGoing = true;
          }
        }
      }

      // Smooth front wheel steering damping
      if (Math.abs(currentSteering - s.steeringAngle) > 0.08) {
        currentSteering = THREE.MathUtils.damp(currentSteering, s.steeringAngle, 9, dt);
        car.setSteeringDeg(currentSteering);
        keepGoing = true;
      }

      // Continuous wheel spin if enabled
      if (s.wheelSpinSpeed > 0) {
        const angularVel = (s.wheelSpinSpeed / 100) * 18.0; // rad/s
        car.spinWheels(angularVel * dt);
        keepGoing = true;
      }

      // Auto-orbit on GPU
      if (s.autoOrbit && !isSoftwareGl) {
        keepGoing = true;
      }

      // Subtle engine idle vibration when audio engine is revving
      if (s.engineAudioEnabled && !isSoftwareGl) {
        const vibe = 0.0008 + (s.throttleLevel / 100) * 0.0028;
        car.bodyGroup.position.y = Math.sin(performance.now() * 0.06) * vibe;
        keepGoing = true;
      } else {
        car.bodyGroup.position.y = 0;
      }

      return keepGoing;
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
        lastTimestamp = now;
        renderDirty = false;

        const keepAlive = needsContinuousFrame(dt);
        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (disposed) return;
          if (renderDirty || keepAlive) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const handleControlStart = () => {
      // Immediately cancel scripted preset transition when user grabs camera
      if (transitionActive) transitionActive = false;
      if (stateRef.current.autoOrbit) {
        onUserOrbitStartRef.current?.();
      }
    };

    const handleControlChange = () => {
      requestRender();
    };

    controls.addEventListener('start', handleControlStart);
    controls.addEventListener('change', handleControlChange);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    controlsApiRef.current = { applyState, setActiveCar, goToPreset, requestRender };
    requestRender();

    return () => {
      disposed = true;
      controlsApiRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('change', handleControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      garage.dispose();
      car.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (contextError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#0d1118] text-[#f4f6f9] p-6 text-center">
        <p className="font-display text-xl font-semibold mb-2">Visualização 3D Indisponível</p>
        <p className="text-sm text-[#98a3b3] max-w-md">{contextError}</p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-testid="showroom-canvas"
      className="fixed inset-0 z-0 isolate w-full h-full cursor-grab active:cursor-grabbing"
    />
  );
}
