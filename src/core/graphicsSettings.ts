export type GraphicsQuality = 'low' | 'high' | 'ultra';

export interface GraphicsPresetConfig {
  id: GraphicsQuality;
  label: string;
  badge: string;
  description: string;
  pixelRatioCap: number;
  enableShadows: boolean;
  shadowMapSize: number;
  anisotropyCap: number;
  vegetationScale: number; // multiplier for palms/trees/shrubs/grass
  enableGrassBlades: boolean;
  enablePostBloom: boolean;
  enableWindShader: boolean;
  enableDustParticles: boolean;
  fogDensity: number;
}

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPresetConfig> = {
  low: {
    id: 'low',
    label: 'Baixa',
    badge: 'Desempenho',
    description: 'Texturas e sombras simplificadas para computadores mais modestos.',
    pixelRatioCap: 1.0,
    enableShadows: false,
    shadowMapSize: 512,
    anisotropyCap: 2,
    vegetationScale: 0.45,
    enableGrassBlades: false,
    enablePostBloom: false,
    enableWindShader: false,
    enableDustParticles: false,
    fogDensity: 0.00062,
  },
  high: {
    id: 'high',
    label: 'Alta',
    badge: 'Equilibrada',
    description: 'Texturas detalhadas, vegetação rica e iluminação de qualidade.',
    pixelRatioCap: 1.5,
    enableShadows: true,
    shadowMapSize: 2048,
    anisotropyCap: 8,
    vegetationScale: 0.85,
    enableGrassBlades: true,
    enablePostBloom: false,
    enableWindShader: true,
    enableDustParticles: true,
    fogDensity: 0.00048,
  },
  ultra: {
    id: 'ultra',
    label: 'ULTRA',
    badge: 'Máxima qualidade',
    description: 'Sombras avançadas, vegetação densa, efeitos atmosféricos e máxima resolução suportada.',
    pixelRatioCap: 2.0,
    enableShadows: true,
    shadowMapSize: 4096,
    anisotropyCap: 16,
    vegetationScale: 1.0,
    enableGrassBlades: true,
    enablePostBloom: true,
    enableWindShader: true,
    enableDustParticles: true,
    fogDensity: 0.00042,
  },
};

export const GRAPHICS_STORAGE_KEY = 'fury_grid_graphics_v1';

export function isValidGraphicsQuality(value: unknown): value is GraphicsQuality {
  return value === 'low' || value === 'high' || value === 'ultra';
}

export function getGraphicsPreset(quality: GraphicsQuality): GraphicsPresetConfig {
  return GRAPHICS_PRESETS[quality] ?? GRAPHICS_PRESETS.high;
}

export function loadGraphicsQuality(): GraphicsQuality {
  try {
    const raw = window.localStorage.getItem(GRAPHICS_STORAGE_KEY);
    if (isValidGraphicsQuality(raw)) return raw;
  } catch {
    // Ignore storage issues
  }
  return 'high';
}

export function saveGraphicsQuality(quality: GraphicsQuality): void {
  try {
    if (isValidGraphicsQuality(quality)) {
      window.localStorage.setItem(GRAPHICS_STORAGE_KEY, quality);
    }
  } catch {
    // Ignore storage issues
  }
}
