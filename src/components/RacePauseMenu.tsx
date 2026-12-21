import { Flag, Home, Play, RotateCcw, Trophy } from 'lucide-react';
import { formatFichas } from '../core/vehicleCatalog';
import { formatRaceTime } from '../race/LapSystem';
import type { RaceFinishSummary } from '../race/types';

interface RacePauseMenuProps {
  mode: 'paused' | 'finished';
  finishSummary: RaceFinishSummary | null;
  onResume: () => void;
  onRestart: () => void;
  onBackToLobby: () => void;
}

export function RacePauseMenu({
  mode,
  finishSummary,
  onResume,
  onRestart,
  onBackToLobby,
}: RacePauseMenuProps) {
  if (mode === 'finished' && finishSummary) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Resultado da corrida"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 p-4"
      >
        <div className="w-full max-w-lg rounded-xl bg-[#0f151f] border border-white/15 shadow-2xl overflow-hidden text-[#f4f6f9]">
          <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
            <div>
              <p className="text-xs font-display font-bold tracking-[0.16em] text-[#fde047] uppercase">
                Corrida Finalizada
              </p>
              <h2 className="font-display text-3xl font-bold mt-0.5 flex items-center gap-2.5">
                <Trophy className="w-7 h-7 text-[#facc15]" aria-hidden="true" />
                {finishSummary.position}º Lugar
              </h2>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-[#94a3b8]">Tempo Total</p>
              <p className="font-mono-num text-xl font-bold text-white">
                {formatRaceTime(finishSummary.totalTimeMs)}
              </p>
            </div>
          </div>

          <div className="px-6 py-4 space-y-4">
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="bg-white/5 px-3 py-2.5 rounded-lg">
                <span className="block text-[10px] uppercase tracking-wider text-[#94a3b8]">Recompensa</span>
                <span className="font-mono-num text-sm font-bold text-[#facc15]">
                  +{formatFichas(finishSummary.rewardEarned ?? 0)}
                </span>
              </div>
              <div className="bg-white/5 px-3 py-2.5 rounded-lg">
                <span className="block text-[10px] uppercase tracking-wider text-[#94a3b8]">Experiência</span>
                <span className="font-mono-num text-sm font-bold text-[#4ade80]">
                  +{finishSummary.xpEarned ?? 0} XP
                </span>
              </div>
              <div className="bg-white/5 px-3 py-2.5 rounded-lg">
                <span className="block text-[10px] uppercase tracking-wider text-[#94a3b8]">Melhor Volta</span>
                <span className="font-mono-num text-sm font-bold text-[#38bdf8]">
                  {finishSummary.bestLapMs ? formatRaceTime(finishSummary.bestLapMs) : '—'}
                </span>
              </div>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94a3b8] mb-2">
                Classificação Final {finishSummary.eventTitle ? `· ${finishSummary.eventTitle}` : ''}
              </p>
              <ol className="space-y-1 max-h-[190px] overflow-y-auto">
                {finishSummary.standings.map((r) => (
                  <li
                    key={r.id}
                    className={`flex items-center justify-between px-3 py-1.5 rounded text-xs ${
                      r.isPlayer
                        ? 'bg-[#2563eb] text-white font-semibold'
                        : 'bg-white/5 text-[#cbd5e1]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-num font-bold w-4 shrink-0">{r.position}º</span>
                      <span className="truncate">{r.name}</span>
                      <span className="text-[10px] opacity-75 truncate">{r.carName}</span>
                    </span>
                    <span className="font-mono-num text-[11px] opacity-85 shrink-0 ml-2">
                      {r.progressPct}%
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={onRestart}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Correr novamente</span>
              </button>
              <button
                type="button"
                onClick={onBackToLobby}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/16 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" aria-hidden="true" />
                <span>Voltar ao Lobby</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Corrida pausada"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/62 p-4"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#0f151f] border border-white/15 shadow-2xl p-6 text-[#f4f6f9]">
        <div className="flex items-center gap-2.5 mb-5">
          <Flag className="w-5 h-5 text-[#38bdf8]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-2xl font-bold leading-none">Pausa</h2>
            <p className="text-xs text-[#94a3b8] mt-1">Circuito de Testes 01</p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>Continuar</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/16 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Reiniciar corrida</span>
          </button>
          <button
            type="button"
            onClick={onBackToLobby}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-[#d8e0eb] hover:text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Voltar ao Lobby</span>
          </button>
        </div>
      </div>
    </div>
  );
}
