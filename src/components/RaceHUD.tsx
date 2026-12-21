import { Pause, Volume2, VolumeX, Zap } from 'lucide-react';
import { formatRaceTime } from '../race/LapSystem';
import type { RaceTrackMeta } from '../race/RaceScene';
import { MAX_RPM, REDLINE_RPM } from '../race/types';
import type { RaceHudSnapshot } from '../race/types';

interface RaceHUDProps {
  snapshot: RaceHudSnapshot;
  trackMeta: RaceTrackMeta | null;
  muted: boolean;
  onToggleMute: () => void;
  onOpenPause: () => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}

export function RaceHUD({
  snapshot,
  trackMeta,
  muted,
  onToggleMute,
  onOpenPause,
}: RaceHUDProps) {
  // Circular tachometer arc sweep: 135° (left bottom) -> 405° (right bottom) = 270° span
  const startDeg = 215;
  const sweepDeg = 240;
  const rpmRatio = Math.max(0, Math.min(1, snapshot.rpm / MAX_RPM));
  const redlineStartRatio = REDLINE_RPM / MAX_RPM;
  const rpmEndDeg = startDeg + sweepDeg * rpmRatio;
  const redlineStartDeg = startDeg + sweepDeg * redlineStartRatio;
  const redlineEndDeg = startDeg + sweepDeg;

  // Minimap coordinate mapping
  const minimapSize = 152;
  const pad = 16;
  const mapPoints = trackMeta?.minimapPoints ?? [];
  const bounds = trackMeta?.minimapBounds ?? { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
  const maxSpan = Math.max(spanX, spanZ);
  const scale = (minimapSize - pad * 2) / maxSpan;
  const offsetX = (minimapSize - spanX * scale) * 0.5;
  const offsetZ = (minimapSize - spanZ * scale) * 0.5;

  const toMapX = (wx: number) => minimapSize - (offsetX + (wx - bounds.minX) * scale);
  const toMapY = (wz: number) => minimapSize - (offsetZ + (wz - bounds.minZ) * scale);

  const trackPath =
    mapPoints.length > 0
      ? mapPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toMapX(p.x).toFixed(1)} ${toMapY(p.z).toFixed(1)}`).join(' ') + ' Z'
      : '';

  const nextCheckpointCoord = trackMeta?.checkpoints[snapshot.beacon.checkpointIndex];

  const keyClass = (pressed: boolean, wide = false) =>
    `inline-flex items-center justify-center rounded border text-[10px] font-mono-num font-semibold transition-colors ${
      wide ? 'px-2.5 h-6' : 'w-6 h-6'
    } ${
      pressed
        ? 'bg-[#2563eb] border-[#60a5fa] text-white'
        : 'bg-[rgba(12,17,26,0.72)] border-white/22 text-[#d4dde9]'
    }`;

  const speedIntensity = snapshot.nitroActive
    ? Math.max(0.65, Math.min(1, (snapshot.speedKmh - 80) / 170))
    : Math.max(0, Math.min(1, (snapshot.speedKmh - 165) / 115));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 isolate select-none overflow-hidden">
      {/* Subtle cinematic high-speed wind / nitro edge vignette (keeps center road completely clear) */}
      {speedIntensity > 0.02 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 transition-opacity duration-150"
          style={{
            opacity: speedIntensity * (snapshot.nitroActive ? 0.58 : 0.42),
            background: snapshot.nitroActive
              ? 'radial-gradient(ellipse 68% 64% at 50% 52%, transparent 56%, rgba(56,189,248,0.18) 82%, rgba(8,18,34,0.48) 100%)'
              : 'radial-gradient(ellipse 68% 64% at 50% 52%, transparent 58%, rgba(12,18,28,0.22) 84%, rgba(6,10,18,0.45) 100%)',
          }}
        />
      )}

      {/* Subtle Top Corner Scrims for crisp readability against bright sunny sky */}
      <div
        aria-hidden="true"
        className="absolute top-0 left-0 w-[340px] h-[160px] bg-gradient-to-br from-black/45 via-black/15 to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute top-0 right-0 w-[290px] h-[290px] bg-gradient-to-bl from-black/38 via-black/10 to-transparent"
      />

      {/* TOP-LEFT: PROGRESSION, TIMER, LAP (matching reference aesthetic) */}
      <div className="absolute top-4 left-5 flex flex-col">
        <span className="font-display text-xs font-bold tracking-[0.14em] text-[#fde047] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
          PROGRESSO
        </span>
        <span
          className="font-display text-5xl font-bold text-white leading-none tabular-nums mt-0.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]"
          data-testid="race-progress"
        >
          {snapshot.progressPercent}%
        </span>
        <span
          className="font-mono-num text-xl font-semibold text-white tracking-tight mt-0.5 drop-shadow-[0_2px_5px_rgba(0,0,0,0.8)]"
          data-testid="race-timer"
        >
          {formatRaceTime(snapshot.elapsedMs)}
        </span>
        <span className="mt-1 text-xs font-semibold tracking-wider text-[#e2e8f0] uppercase drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          Volta{' '}
          <span className="font-mono-num text-white" data-testid="race-lap">
            {snapshot.currentLap}/{snapshot.totalLaps}
          </span>
        </span>
      </div>

      {/* TOP-RIGHT: RANKING TABLE (1..8) showing Position, Pilot, Car Model, Progress */}
      <div className="absolute top-4 right-5 flex flex-col items-end w-[274px]">
        <div className="flex items-center justify-between w-full mb-1">
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Ativar áudio da corrida' : 'Silenciar áudio da corrida'}
              className="w-7 h-7 rounded bg-[rgba(15,20,28,0.84)] border border-white/18 text-[#e2e8f0] hover:bg-[rgba(30,40,54,0.95)] flex items-center justify-center cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onOpenPause}
              aria-label="Pausar corrida"
              className="w-7 h-7 rounded bg-[rgba(15,20,28,0.84)] border border-white/18 text-[#e2e8f0] hover:bg-[rgba(30,40,54,0.95)] flex items-center justify-center cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="font-display text-xs font-bold tracking-[0.14em] text-white bg-[rgba(18,24,33,0.86)] px-2.5 py-0.5 rounded-sm">
            RANKING
          </span>
        </div>

        <ol className="w-full flex flex-col gap-[2px]" aria-label="Classificação da corrida">
          {snapshot.ranking.slice(0, 8).map((row) => (
            <li
              key={row.id}
              className={`flex items-center h-[26px] text-[11px] overflow-hidden ${
                row.isPlayer
                  ? 'bg-gradient-to-r from-[#38bdf8] via-[#2563eb] to-[#1d4ed8] text-white font-semibold'
                  : 'bg-[rgba(17,22,30,0.82)] text-[#eef2f7]'
              }`}
            >
              <span className="w-[24px] h-full flex items-center justify-center font-mono-num text-[11px] font-bold shrink-0 bg-white/95 text-[#0f172a]">
                {row.position}
              </span>
              <div className="px-2 flex-1 min-w-0 flex items-center justify-between gap-1.5">
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-[11px] font-semibold">{row.name}</div>
                  <div className="truncate text-[9px] opacity-80">{row.carName}</div>
                </div>
                <span className="font-mono-num text-[10px] shrink-0 opacity-90">
                  {row.progressPct}%
                </span>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* WORLD-PROJECTED CHECKPOINT PIN */}
      {snapshot.beacon.visible && (
        <div
          className="absolute flex flex-col items-center -translate-x-1/2 -translate-y-full transition-none"
          style={{
            left: `${snapshot.beacon.screenX * 100}%`,
            top: `${snapshot.beacon.screenY * 100}%`,
          }}
        >
          <span className="font-display text-[11px] font-bold tracking-[0.12em] text-[#fde047] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
            {snapshot.beacon.isFinishLine ? 'CHEGADA' : 'CHECKPOINT'}
          </span>
          <span className="font-mono-num text-base font-bold text-white leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
            {snapshot.beacon.distanceMeters}m
          </span>
          <span className="mt-0.5 w-3 h-3 rounded-full bg-[#fde047] border-2 border-white shadow-[0_0_8px_rgba(250,204,21,0.85)]" />
        </div>
      )}

      {/* COUNTDOWN OVERLAY (3, 2, 1, VAI!) positioned clearly in upper sky zone */}
      {snapshot.countdownLabel && (
        <div className="absolute inset-x-0 top-[24%] flex items-center justify-center">
          <span
            className={`font-display font-bold tracking-wider drop-shadow-[0_6px_22px_rgba(0,0,0,0.75)] ${
              snapshot.countdownLabel === 'VAI!'
                ? 'text-7xl sm:text-8xl text-[#38bdf8]'
                : 'text-8xl sm:text-9xl text-white'
            }`}
          >
            {snapshot.countdownLabel}
          </span>
        </div>
      )}

      {/* BOTTOM-LEFT: CIRCULAR SPEEDOMETER / TACHOMETER + NITRO BAR */}
      <div className="absolute bottom-4 left-5 flex items-end gap-3">
        <div className="relative w-[178px] h-[178px]">
          <svg
            viewBox="0 0 180 180"
            className="w-full h-full drop-shadow-[0_4px_14px_rgba(0,0,0,0.55)]"
            aria-hidden="true"
          >
            {/* Dark circular backing */}
            <circle
              cx="90"
              cy="90"
              r="82"
              fill="rgba(16,24,34,0.72)"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.5"
            />
            {/* Inactive RPM track */}
            <path
              d={describeArc(90, 90, 74, startDeg, startDeg + sweepDeg)}
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Redline guide arc */}
            <path
              d={describeArc(90, 90, 74, redlineStartDeg, redlineEndDeg)}
              fill="none"
              stroke="rgba(239,68,68,0.65)"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Active sweeping RPM arc */}
            {rpmRatio > 0.02 && (
              <path
                d={describeArc(90, 90, 74, startDeg, Math.min(redlineEndDeg, rpmEndDeg))}
                fill="none"
                stroke={snapshot.rpm >= REDLINE_RPM ? '#ef4444' : snapshot.nitroActive ? '#38bdf8' : '#d9f99d'}
                strokeWidth="6.5"
                strokeLinecap="round"
              />
            )}
            {/* Subtle numeric RPM ticks (1..8) */}
            {[1, 2, 3, 4, 5, 6, 7, 8].map((tick) => {
              const frac = tick / 8.4;
              const pt = polarToCartesian(90, 90, 58, startDeg + sweepDeg * frac);
              return (
                <text
                  key={tick}
                  x={pt.x}
                  y={pt.y + 3.5}
                  textAnchor="middle"
                  fill={tick >= 7 ? '#fca5a5' : 'rgba(255,255,255,0.82)'}
                  fontSize="11"
                  fontWeight="600"
                  className="font-mono-num"
                >
                  {tick}
                </text>
              );
            })}
          </svg>

          {/* Inner numeric readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
            <span
              className="font-display text-3xl font-bold text-white leading-none"
              data-testid="race-gear"
            >
              {snapshot.gearLabel}
            </span>
            <div className="mt-1.5 flex items-center gap-2 text-[9px] font-mono-num font-bold tracking-wider">
              <span className={snapshot.absActive ? 'text-[#facc15]' : 'text-white/45'}>ABS</span>
              <span className={snapshot.espActive ? 'text-[#facc15]' : 'text-white/45'}>ESP</span>
              <span className={snapshot.tcsActive ? 'text-[#facc15]' : 'text-white/45'}>TCS</span>
            </div>
            <span
              className="font-mono-num text-[44px] font-bold text-white leading-none mt-1 tracking-tight"
              data-testid="race-speed"
            >
              {snapshot.speedKmh}
            </span>
            <span className="text-[11px] font-medium text-[#cbd5e1] leading-none mt-0.5">
              km/h
            </span>
          </div>
        </div>

        {/* Integrated NITRO energy bar */}
        <div className="mb-3 flex flex-col gap-1 w-[112px]">
          <div className="flex items-center justify-between text-[11px] font-display font-bold tracking-wider">
            <span className={`inline-flex items-center gap-1 ${snapshot.nitroActive ? 'text-[#7dd3fc]' : 'text-white'} drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]`}>
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              NITRO
            </span>
            <span className="font-mono-num text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" data-testid="race-nitro">
              {snapshot.nitroPercent}%
            </span>
          </div>
          <div className="w-full h-3 rounded-sm bg-[rgba(12,18,28,0.82)] border border-white/25 overflow-hidden p-[1px]">
            <div
              className={`h-full rounded-[1px] transition-[width] duration-75 ${
                snapshot.nitroActive
                  ? 'bg-gradient-to-r from-[#0ea5e9] via-[#38bdf8] to-[#e0f2fe]'
                  : 'bg-gradient-to-r from-[#1d4ed8] to-[#38bdf8]'
              }`}
              style={{ width: `${snapshot.nitroPercent}%` }}
            />
          </div>
          <span className="text-[10px] text-[#e2e8f0]/90 font-medium drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            Segure SHIFT
          </span>
        </div>
      </div>

      {/* BOTTOM-CENTER: Lap delta badge + discreet live PC keycaps */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        {snapshot.lapDeltaMs !== null && snapshot.lastLapMs !== null && (
          <div
            className={`px-2.5 py-0.5 rounded-sm font-mono-num text-xs font-bold text-white shadow ${
              snapshot.lapDeltaMs <= 0 ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
            }`}
          >
            {snapshot.lapDeltaMs <= 0 ? '-' : '+'}
            {formatRaceTime(Math.abs(snapshot.lapDeltaMs))}
          </div>
        )}

        <div className="hidden md:flex items-center gap-1.5">
          <span className={keyClass(snapshot.input.throttle)}>W</span>
          <span className={keyClass(snapshot.input.left)}>A</span>
          <span className={keyClass(snapshot.input.reverse)}>S</span>
          <span className={keyClass(snapshot.input.right)}>D</span>
          <span className="w-1" />
          <span className={keyClass(snapshot.input.brake, true)}>ESPAÇO</span>
          <span className={keyClass(snapshot.input.nitro, true)}>SHIFT</span>
          <span className="ml-2 px-1.5 py-0.5 rounded bg-[rgba(12,17,26,0.62)] text-[10px] font-medium text-white">
            ESC Pausar
          </span>
        </div>
      </div>

      {/* BOTTOM-RIGHT: CIRCULAR MINIMAP */}
      <div className="absolute bottom-4 right-5 flex flex-col items-center">
        <span className="mb-1 text-xs font-mono-num font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
          {snapshot.beacon.distanceMeters}m
        </span>
        <div className="relative w-[152px] h-[152px] rounded-full bg-[rgba(14,20,30,0.68)] border border-white/40 overflow-hidden shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
          <svg width={minimapSize} height={minimapSize} viewBox={`0 0 ${minimapSize} ${minimapSize}`}>
            {trackPath && (
              <>
                <path
                  d={trackPath}
                  fill="none"
                  stroke="rgba(15,23,42,0.8)"
                  strokeWidth="8"
                  strokeLinejoin="round"
                />
                <path
                  d={trackPath}
                  fill="none"
                  stroke="#cbd5e1"
                  strokeWidth="4.2"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Next checkpoint marker */}
            {nextCheckpointCoord && (
              <circle
                cx={toMapX(nextCheckpointCoord.x)}
                cy={toMapY(nextCheckpointCoord.z)}
                r="5.5"
                fill="#facc15"
                stroke="#0f172a"
                strokeWidth="1.5"
              />
            )}

            {/* AI opponents */}
            {snapshot.minimapRacers
              .filter((r) => !r.isPlayer)
              .map((r) => (
                <circle
                  key={r.id}
                  cx={toMapX(r.x)}
                  cy={toMapY(r.z)}
                  r="3.2"
                  fill={r.color}
                  stroke="#0f172a"
                  strokeWidth="1"
                />
              ))}

            {/* Player directional chevron */}
            <g
              transform={`translate(${toMapX(snapshot.playerPos.x)}, ${toMapY(snapshot.playerPos.z)}) rotate(${-snapshot.playerPos.heading * (180 / Math.PI)})`}
            >
              <polygon
                points="0,-7 5,5 0,2.5 -5,5"
                fill="#38bdf8"
                stroke="#ffffff"
                strokeWidth="1.2"
              />
            </g>
          </svg>
          <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[10px] font-bold text-white/85">
            N
          </span>
        </div>
      </div>
    </div>
  );
}
