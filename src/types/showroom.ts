export type CameraPresetId =
  | 'hero'
  | 'front'
  | 'rear'
  | 'sideRight'
  | 'sideLeft'
  | 'top'
  | 'wheel'
  | 'underbody';

export type EnvironmentMode = 'day' | 'sunset' | 'night';

export type UnderglowMode = 'off' | 'low' | 'high';

export type DockTabId = 'cameras' | 'lights' | 'car' | 'environment' | 'audio';

export interface ShowroomState {
  cameraPreset: CameraPresetId;
  environmentMode: EnvironmentMode;
  headlightsOn: boolean;
  underglowMode: UnderglowMode;
  steeringAngle: number; // degrees (-32 to +32)
  wheelSpinSpeed: number; // 0 to 100 (% display speed)
  autoOrbit: boolean;
  engineAudioEnabled: boolean;
  throttleLevel: number; // 0 to 100 (%)
  hudCollapsed: boolean;
  activeTab: DockTabId;
}

export interface CameraPresetConfig {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface CarDimensions {
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  frontAxleZ: number;
  rearAxleZ: number;
  frontTrackHalf: number;
  rearTrackHalf: number;
  wheelRadius: number;
  wheelWidthFront: number;
  wheelWidthRear: number;
  groundClearance: number;
  bodyBaseY: number;
}
