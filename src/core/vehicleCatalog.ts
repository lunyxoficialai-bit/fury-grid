export type VehicleCategory = 'sports' | 'supercar' | 'hypercar';

export type VehicleModelId =
  | 'skyline-r34'
  | 'supra-mk4'
  | 'evo-ix'
  | 'gtr-r35'
  | 'porsche-gt3rs'
  | 'huracan'
  | 'mclaren-720s'
  | 'bugatti-chiron';

export interface VehiclePerformanceStats {
  topSpeedMs: number;    // m/s top speed ceiling (without nitro)
  nitroSpeedMs: number;  // m/s top speed ceiling (with nitro)
  accelFactor: number;   // relative acceleration multiplier (1.0 = R34 baseline)
  brakeFactor: number;   // relative braking multiplier
  handlingFactor: number;// relative corner grip multiplier
  // Display ratings (0..100) for catalog UI bars
  speedRating: number;
  accelRating: number;
  handlingRating: number;
}

export interface CatalogVehicle {
  id: VehicleModelId;
  name: string;
  shortName: string;
  brand: string;
  category: VehicleCategory;
  categoryLabel: string;
  price: number; // In Fichas de Corrida (F)
  defaultOwned: boolean;
  primaryColor: string;
  accentColor: string;
  /** Optional external GLB/GLTF model URL for future upgrades */
  glbUrl?: string;
  /** True when vehicle has an authentic individual 3D model ready */
  modelReady: boolean;
  year: number;
  drivetrain: string;
  powerLabel: string;
  stats: VehiclePerformanceStats;
}

export const ELIGIBLE_RACE_CATEGORIES: ReadonlyArray<VehicleCategory> = [
  'sports',
  'supercar',
  'hypercar',
];

/**
 * Central editable catalog of all FURY GRID vehicles.
 * Prices and stats are authoritative here so UI manipulation cannot alter costs.
 */
export const VEHICLE_CATALOG: ReadonlyArray<CatalogVehicle> = [
  {
    id: 'skyline-r34',
    name: 'Nissan Skyline GT-R R34',
    shortName: 'Skyline R34',
    brand: 'Nissan',
    category: 'sports',
    categoryLabel: 'Esportivo',
    price: 0,
    defaultOwned: true,
    primaryColor: '#d1d5db',
    accentColor: '#1d4ed8',
    modelReady: true,
    year: 1999,
    drivetrain: 'AWD · 2.6L Biturbo',
    powerLabel: '330 cv',
    stats: {
      topSpeedMs: 78.0,
      nitroSpeedMs: 89.0,
      accelFactor: 1.0,
      brakeFactor: 1.0,
      handlingFactor: 1.0,
      speedRating: 74,
      accelRating: 76,
      handlingRating: 82,
    },
  },
  {
    id: 'supra-mk4',
    name: 'Toyota Supra MK4',
    shortName: 'Supra MK4',
    brand: 'Toyota',
    category: 'sports',
    categoryLabel: 'Esportivo',
    price: 180_000,
    defaultOwned: false,
    primaryColor: '#dc2626',
    accentColor: '#111827',
    modelReady: true,
    year: 1997,
    drivetrain: 'RWD · 3.0L 2JZ-GTE',
    powerLabel: '420 cv',
    stats: {
      topSpeedMs: 81.0,
      nitroSpeedMs: 92.0,
      accelFactor: 1.05,
      brakeFactor: 1.02,
      handlingFactor: 0.99,
      speedRating: 79,
      accelRating: 80,
      handlingRating: 79,
    },
  },
  {
    id: 'evo-ix',
    name: 'Mitsubishi Lancer Evolution IX',
    shortName: 'Lancer Evo IX',
    brand: 'Mitsubishi',
    category: 'sports',
    categoryLabel: 'Esportivo',
    price: 220_000,
    defaultOwned: false,
    primaryColor: '#f3f4f6',
    accentColor: '#b91c1c',
    modelReady: true,
    year: 2006,
    drivetrain: 'AWD · 2.0L Turbo',
    powerLabel: '400 cv',
    stats: {
      topSpeedMs: 79.5,
      nitroSpeedMs: 90.5,
      accelFactor: 1.08,
      brakeFactor: 1.06,
      handlingFactor: 1.08,
      speedRating: 77,
      accelRating: 83,
      handlingRating: 88,
    },
  },
  {
    id: 'gtr-r35',
    name: 'Nissan GT-R R35',
    shortName: 'GT-R R35',
    brand: 'Nissan',
    category: 'supercar',
    categoryLabel: 'Superesportivo',
    price: 350_000,
    defaultOwned: false,
    primaryColor: '#1e3a5f',
    accentColor: '#38bdf8',
    modelReady: true,
    year: 2022,
    drivetrain: 'AWD · 3.8L V6 Biturbo',
    powerLabel: '570 cv',
    stats: {
      topSpeedMs: 86.0,
      nitroSpeedMs: 97.5,
      accelFactor: 1.15,
      brakeFactor: 1.1,
      handlingFactor: 1.08,
      speedRating: 85,
      accelRating: 88,
      handlingRating: 87,
    },
  },
  {
    id: 'porsche-gt3rs',
    name: 'Porsche 911 GT3 RS',
    shortName: '911 GT3 RS',
    brand: 'Porsche',
    category: 'supercar',
    categoryLabel: 'Superesportivo',
    price: 650_000,
    defaultOwned: false,
    primaryColor: '#f97316',
    accentColor: '#18181b',
    modelReady: true,
    year: 2023,
    drivetrain: 'RWD · 4.0L Flat-6',
    powerLabel: '525 cv',
    stats: {
      topSpeedMs: 87.5,
      nitroSpeedMs: 98.5,
      accelFactor: 1.18,
      brakeFactor: 1.18,
      handlingFactor: 1.19,
      speedRating: 87,
      accelRating: 89,
      handlingRating: 96,
    },
  },
  {
    id: 'huracan',
    name: 'Lamborghini Huracán',
    shortName: 'Huracán EVO',
    brand: 'Lamborghini',
    category: 'supercar',
    categoryLabel: 'Superesportivo',
    price: 900_000,
    defaultOwned: false,
    primaryColor: '#0284c7',
    accentColor: '#0f172a',
    modelReady: true,
    year: 2022,
    drivetrain: 'AWD · 5.2L V10',
    powerLabel: '640 cv',
    stats: {
      topSpeedMs: 91.5,
      nitroSpeedMs: 103.0,
      accelFactor: 1.24,
      brakeFactor: 1.16,
      handlingFactor: 1.14,
      speedRating: 92,
      accelRating: 93,
      handlingRating: 92,
    },
  },
  {
    id: 'mclaren-720s',
    name: 'McLaren 720S',
    shortName: 'McLaren 720S',
    brand: 'McLaren',
    category: 'supercar',
    categoryLabel: 'Superesportivo',
    price: 1_100_000,
    defaultOwned: false,
    primaryColor: '#ea580c',
    accentColor: '#111827',
    modelReady: true,
    year: 2021,
    drivetrain: 'RWD · 4.0L V8 Biturbo',
    powerLabel: '720 cv',
    stats: {
      topSpeedMs: 94.5,
      nitroSpeedMs: 106.0,
      accelFactor: 1.28,
      brakeFactor: 1.2,
      handlingFactor: 1.17,
      speedRating: 95,
      accelRating: 95,
      handlingRating: 94,
    },
  },
  {
    id: 'bugatti-chiron',
    name: 'Bugatti Chiron',
    shortName: 'Bugatti Chiron',
    brand: 'Bugatti',
    category: 'hypercar',
    categoryLabel: 'Hypercar',
    price: 2_000_000,
    defaultOwned: false,
    primaryColor: '#1d4ed8',
    accentColor: '#0b1120',
    modelReady: true,
    year: 2022,
    drivetrain: 'AWD · 8.0L W16 Quad-Turbo',
    powerLabel: '1.500 cv',
    stats: {
      topSpeedMs: 105.0,
      nitroSpeedMs: 118.0,
      accelFactor: 1.42,
      brakeFactor: 1.25,
      handlingFactor: 1.15,
      speedRating: 100,
      accelRating: 100,
      handlingRating: 93,
    },
  },
];

export function getCatalogVehicle(id: string): CatalogVehicle {
  return VEHICLE_CATALOG.find((v) => v.id === id) ?? VEHICLE_CATALOG[0];
}

export function isVehicleEligibleForRace(vehicle: CatalogVehicle): boolean {
  return ELIGIBLE_RACE_CATEGORIES.includes(vehicle.category);
}

const ptBrNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export function formatFichas(amount: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  return `F ${ptBrNumber.format(safe)}`;
}

export function formatFichasBare(amount: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  return ptBrNumber.format(safe);
}
