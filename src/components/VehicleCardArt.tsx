import type { VehicleModelId } from '../core/vehicleCatalog';

interface VehicleCardArtProps {
  modelId: VehicleModelId;
  primaryColor: string;
  accentColor: string;
  className?: string;
}

const SILHOUETTE_PATHS: Record<VehicleModelId, { body: string; glass: string; wing?: string; wheelL: number; wheelR: number }> = {
  'skyline-r34': {
    body: 'M 14 58 L 22 44 L 46 38 L 76 23 L 130 23 L 154 37 L 194 42 L 204 56 L 198 63 L 16 63 Z',
    glass: 'M 78 27 L 126 27 L 146 37 L 60 37 Z',
    wing: 'M 18 42 L 24 26 L 36 26 L 32 42 Z',
    wheelL: 52,
    wheelR: 158,
  },
  'supra-mk4': {
    body: 'M 16 58 L 26 42 L 54 36 L 86 24 L 134 25 L 162 39 L 198 46 L 204 58 L 198 63 L 16 63 Z',
    glass: 'M 86 28 L 128 29 L 150 38 L 68 38 Z',
    wing: 'M 20 42 Q 26 22 42 40 Z',
    wheelL: 54,
    wheelR: 158,
  },
  'evo-ix': {
    body: 'M 16 58 L 22 42 L 42 40 L 66 20 L 126 20 L 150 38 L 196 42 L 202 58 L 196 63 L 16 63 Z',
    glass: 'M 68 24 L 122 24 L 142 38 L 52 38 Z',
    wing: 'M 18 40 L 22 18 L 32 18 L 30 40 Z',
    wheelL: 50,
    wheelR: 158,
  },
  'gtr-r35': {
    body: 'M 14 58 L 20 40 L 50 36 L 84 22 L 132 23 L 160 38 L 198 44 L 205 58 L 198 63 L 16 63 Z',
    glass: 'M 84 26 L 128 27 L 148 38 L 64 38 Z',
    wing: 'M 18 39 L 22 31 L 34 32 L 32 39 Z',
    wheelL: 52,
    wheelR: 162,
  },
  'porsche-gt3rs': {
    body: 'M 16 58 L 24 44 L 58 34 L 98 22 L 138 24 L 168 39 L 200 48 L 204 59 L 198 63 L 16 63 Z',
    glass: 'M 94 26 L 132 28 L 154 38 L 72 38 Z',
    wing: 'M 16 42 L 22 20 L 42 22 L 34 42 Z',
    wheelL: 54,
    wheelR: 156,
  },
  huracan: {
    body: 'M 16 58 L 24 42 L 62 34 L 106 24 L 140 28 L 178 44 L 204 54 L 202 62 L 16 62 Z',
    glass: 'M 98 28 L 134 31 L 154 40 L 76 40 Z',
    wing: 'M 22 41 L 34 36 L 38 41 Z',
    wheelL: 54,
    wheelR: 160,
  },
  'mclaren-720s': {
    body: 'M 16 58 L 24 44 L 56 34 L 98 23 L 138 26 L 176 43 L 204 53 L 202 62 L 16 62 Z',
    glass: 'M 92 27 L 134 29 L 154 39 L 70 39 Z',
    wheelL: 54,
    wheelR: 160,
  },
  'bugatti-chiron': {
    body: 'M 12 58 L 20 42 L 60 32 L 102 22 L 142 26 L 176 40 L 204 50 L 202 62 L 14 62 Z',
    glass: 'M 98 26 L 136 29 L 156 38 L 76 38 Z',
    wheelL: 54,
    wheelR: 162,
  },
};

export function VehicleCardArt({ modelId, primaryColor, accentColor, className = '' }: VehicleCardArtProps) {
  const s = SILHOUETTE_PATHS[modelId];
  const gradId = `car-grad-${modelId}`;
  return (
    <svg
      viewBox="0 0 220 82"
      className={`w-full h-full ${className}`}
      role="img"
      aria-label={`Silhueta do veículo ${modelId}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={primaryColor} stopOpacity="1" />
          <stop offset="70%" stopColor={primaryColor} stopOpacity="0.88" />
          <stop offset="100%" stopColor={accentColor} stopOpacity="0.96" />
        </linearGradient>
      </defs>
      {/* Subtle floor reflection pool */}
      <ellipse cx="110" cy="68" rx="88" ry="6" fill="rgba(56,189,248,0.2)" />
      {/* Rear wing */}
      {s.wing && <path d={s.wing} fill={accentColor} stroke="rgba(255,255,255,0.25)" strokeWidth="1" />}
      {/* Main body */}
      <path d={s.body} fill={`url(#${gradId})`} stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
      {/* Signature R34 blue diagonal stripes cue */}
      {modelId === 'skyline-r34' && (
        <g fill="#1d4ed8" opacity="0.88">
          <polygon points="36,54 50,54 64,41 52,41" />
          <polygon points="56,57 72,57 86,43 72,43" />
          <polygon points="78,59 94,59 108,46 94,46" />
          <polygon points="100,60 116,60 128,49 114,49" />
        </g>
      )}
      {/* Bugatti Chiron C-line side sweep */}
      {modelId === 'bugatti-chiron' && (
        <path
          d="M 102 25 C 122 30 126 52 94 58"
          fill="none"
          stroke="#93c5fd"
          strokeWidth="2.4"
        />
      )}
      {/* Cabin glass */}
      <path d={s.glass} fill="#0b1120" opacity="0.9" stroke="rgba(255,255,255,0.28)" strokeWidth="0.8" />
      {/* Headlight & Taillight glow */}
      <rect x="193" y="47" width="8" height="3.5" rx="1" fill="#e0f2fe" />
      <rect x="16" y="48" width="9" height="3.5" rx="1" fill="#ef4444" />
      {/* Wheels */}
      {[s.wheelL, s.wheelR].map((wx) => (
        <g key={wx} transform={`translate(${wx}, 60)`}>
          <circle r="14" fill="#111827" stroke="#374151" strokeWidth="1.5" />
          <circle r="9" fill="#64748b" stroke="#cbd5e1" strokeWidth="1" />
          <circle r="3" fill="#0f172a" />
          <line x1="-8" y1="0" x2="8" y2="0" stroke="#1e293b" strokeWidth="1.5" />
          <line x1="0" y1="-8" x2="0" y2="8" stroke="#1e293b" strokeWidth="1.5" />
        </g>
      ))}
    </svg>
  );
}
