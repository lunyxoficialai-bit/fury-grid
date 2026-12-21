import { AlertCircle, CheckCircle2, Clock, Flag, Globe, ShieldCheck, Trophy, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PlayerProgress } from '../core/economy';
import {
  MUNDIAL_CONFIG,
  getActiveDailyMissions,
  getCountdownToMidnight,
} from '../core/missions';
import type { DailyMissionConfig } from '../core/missions';
import {
  formatFichas,
  formatFichasBare,
  getCatalogVehicle,
  isVehicleEligibleForRace,
} from '../core/vehicleCatalog';

interface MissionsModalProps {
  initialTab: 'daily' | 'mundial';
  progress: PlayerProgress;
  onClose: () => void;
  onStartDailyMission: (mission: DailyMissionConfig) => { ok: boolean; message: string };
  onStartMundial: () => { ok: boolean; message: string };
}

export function MissionsModal({
  initialTab,
  progress,
  onClose,
  onStartDailyMission,
  onStartMundial,
}: MissionsModalProps) {
  const [tab, setTab] = useState<'daily' | 'mundial'>(initialTab);
  const [confirmMission, setConfirmMission] = useState<DailyMissionConfig | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetClock, setResetClock] = useState(() => getCountdownToMidnight());

  useEffect(() => {
    const id = window.setInterval(() => setResetClock(getCountdownToMidnight()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const missions = getActiveDailyMissions(progress.dailyResetDateKey);
  const activeCar = getCatalogVehicle(progress.activeCarId);
  const carEligible = isVehicleEligibleForRace(activeCar);

  const handleConfirmDaily = () => {
    if (!confirmMission) return;
    if (!carEligible) {
      setErrorMsg('Apenas carros esportivos, superesportivos ou hypercars podem participar.');
      setConfirmMission(null);
      return;
    }
    const res = onStartDailyMission(confirmMission);
    if (!res.ok) {
      setErrorMsg(res.message);
      setConfirmMission(null);
    }
  };

  const handleEnterMundial = () => {
    if (!carEligible) {
      setErrorMsg('Apenas carros esportivos, superesportivos ou hypercars podem participar.');
      return;
    }
    const res = onStartMundial();
    if (!res.ok) {
      setErrorMsg(res.message);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Missões e Campeonato Mundial"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl bg-[#0b1018] border border-white/15 shadow-2xl overflow-hidden text-[#f4f6f9]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0e1522]">
          <div>
            <p className="text-[10px] font-display font-bold tracking-[0.2em] text-[#38bdf8] uppercase">
              FURY GRID · Competições
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold italic tracking-wide leading-tight">
              {tab === 'mundial' ? 'MUNDIAL' : 'MISSÕES DIÁRIAS'}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-[rgba(15,23,42,0.9)] border border-white/15">
              <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#fde047] via-[#eab308] to-[#b45309] text-[#0f172a] font-display text-xs font-extrabold flex items-center justify-center">
                F
              </span>
              <span className="font-mono-num text-sm font-bold text-white">
                {formatFichasBare(progress.balance)}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar missões"
              className="w-9 h-9 rounded-lg bg-white/8 hover:bg-white/16 text-[#cbd5e1] hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Category Tabs + Reset Countdown + Active Car Eligibility */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTab('daily');
                setErrorMsg(null);
              }}
              aria-pressed={tab === 'daily'}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md font-display text-xs font-bold tracking-wider uppercase cursor-pointer ${
                tab === 'daily'
                  ? 'bg-[#2563eb] text-white'
                  : 'bg-white/6 text-[#94a3b8] hover:text-white hover:bg-white/12'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Missões Diárias (10)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('mundial');
                setErrorMsg(null);
              }}
              aria-pressed={tab === 'mundial'}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md font-display text-xs font-bold tracking-wider uppercase cursor-pointer ${
                tab === 'mundial'
                  ? 'bg-gradient-to-r from-[#ca8a04] to-[#eab308] text-[#0f172a]'
                  : 'bg-white/6 text-[#94a3b8] hover:text-white hover:bg-white/12'
              }`}
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mundial</span>
            </button>
          </div>

          <div className="flex items-center gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-[#cbd5e1]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#4ade80]" aria-hidden="true" />
              <span>
                {activeCar.shortName} ({activeCar.categoryLabel})
              </span>
            </span>
            {tab === 'daily' && (
              <span className="inline-flex items-center gap-1.5 text-[#fde047] font-mono-num">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Renova em {resetClock}</span>
              </span>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="mx-6 mt-3 px-4 py-2 rounded-lg bg-[#7f1d1d] border border-[#ef4444]/60 text-xs font-bold text-[#fecaca] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'daily' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {missions.map((m, idx) => {
                const canAfford = progress.balance >= m.entryFee;
                const diffColor =
                  m.difficulty === 'Fácil'
                    ? 'bg-[#14532d] text-[#86efac]'
                    : m.difficulty === 'Médio'
                      ? 'bg-[#1e3a8a] text-[#93c5fd]'
                      : m.difficulty === 'Difícil'
                        ? 'bg-[#7c2d12] text-[#fdba74]'
                        : 'bg-[#7f1d1d] text-[#fca5a5]';

                return (
                  <article
                    key={m.id}
                    className="rounded-xl bg-[#111827] border border-white/12 hover:border-[#38bdf8]/55 p-4 flex flex-col gap-2.5 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono-num text-[#64748b] uppercase tracking-wider">
                          Missão {String(idx + 1).padStart(2, '0')} · {m.modeLabel}
                        </span>
                        <h3 className="font-display text-lg font-bold text-white leading-tight">
                          {m.name}
                        </h3>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${diffColor}`}>
                        {m.difficulty}
                      </span>
                    </div>

                    <p className="text-xs text-[#94a3b8] leading-relaxed">{m.description}</p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-[#cbd5e1]">
                      <span>{m.laps} {m.laps === 1 ? 'volta' : 'voltas'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{m.opponentsCount} adversários</span>
                      <span aria-hidden="true">·</span>
                      <span>{m.winCondition}</span>
                    </div>

                    <div className="mt-auto pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-4 text-xs">
                        <div>
                          <span className="block text-[9px] uppercase tracking-wider text-[#94a3b8]">Entrada</span>
                          <span className="font-mono-num font-bold text-white">
                            {m.entryFee === 0 ? 'GRÁTIS' : formatFichas(m.entryFee)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[9px] uppercase tracking-wider text-[#94a3b8]">Prêmio</span>
                          <span className="font-mono-num font-bold text-[#facc15]">
                            {formatFichas(m.reward)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setConfirmMission(m);
                        }}
                        className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          canAfford
                            ? 'bg-[#2563eb] hover:bg-[#1d4ed8] text-white'
                            : 'bg-white/10 hover:bg-white/16 text-[#cbd5e1]'
                        }`}
                      >
                        Participar
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* MUNDIAL INTERNATIONAL CHAMPIONSHIP VIEW */
            <div className="space-y-5">
              <div className="relative h-[220px] rounded-xl overflow-hidden border border-[#facc15]/45 shadow-xl">
                <img
                  src="/assets/aistudio/image_2505ee7b.png"
                  alt="Grid internacional do campeonato Mundial"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#090d16] via-[#090d16]/55 to-transparent" />
                <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#eab308] text-[#0f172a] font-display text-[10px] font-extrabold tracking-widest uppercase">
                      <Globe className="w-3 h-3" aria-hidden="true" />
                      Campeonato Internacional
                    </span>
                    <h3 className="font-display text-4xl sm:text-5xl font-extrabold italic tracking-wide text-white leading-none mt-2">
                      {MUNDIAL_CONFIG.name}
                    </h3>
                    <p className="text-xs text-[#e2e8f0] max-w-xl mt-1.5">
                      {MUNDIAL_CONFIG.description}
                    </p>
                  </div>
                </div>
              </div>

              {/* Official Prize Breakdown (exclusive, non-stacking) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { place: '1º Lugar', amount: MUNDIAL_CONFIG.payouts.first, accent: 'border-[#facc15] text-[#fde047]' },
                  { place: '2º Lugar', amount: MUNDIAL_CONFIG.payouts.second, accent: 'border-[#cbd5e1] text-white' },
                  { place: '3º Lugar', amount: MUNDIAL_CONFIG.payouts.third, accent: 'border-[#fb923c] text-[#fdba74]' },
                  { place: 'Participação (4º–8º)', amount: MUNDIAL_CONFIG.payouts.participation, accent: 'border-[#38bdf8]/60 text-[#7dd3fc]' },
                ].map((prize) => (
                  <div
                    key={prize.place}
                    className={`rounded-xl bg-[#111827] border ${prize.accent} px-4 py-3.5`}
                  >
                    <span className="block text-[10px] uppercase tracking-wider text-[#94a3b8]">
                      {prize.place}
                    </span>
                    <span className="font-mono-num text-base sm:text-lg font-extrabold block mt-1">
                      {formatFichas(prize.amount)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Info & Action Row */}
              <div className="rounded-xl bg-[#111827] border border-white/12 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2 text-xs">
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-[#94a3b8]">Inscrição</span>
                    <span className="font-mono-num font-bold text-[#facc15]">
                      {formatFichas(MUNDIAL_CONFIG.entryFee)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-[#94a3b8]">Competidores</span>
                    <span className="font-semibold text-white">8 pilotos</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-[#94a3b8]">Tipo de Corrida</span>
                    <span className="font-semibold text-white">3 Voltas · Circuito 01</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-[#94a3b8]">Categoria</span>
                    <span className="font-semibold text-[#4ade80]">Esportivos+</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleEnterMundial}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-lg bg-gradient-to-r from-[#eab308] to-[#facc15] hover:from-[#ca8a04] hover:to-[#eab308] text-[#0f172a] font-display text-sm font-extrabold tracking-widest uppercase shadow-lg cursor-pointer"
                >
                  <Flag className="w-4 h-4" aria-hidden="true" />
                  <span>Participar</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Overlay for Daily Mission Entry Fee */}
      {confirmMission && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar participação na missão"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#0f172a] border border-white/18 p-6 shadow-2xl text-white">
            <h3 className="font-display text-xl font-bold">{confirmMission.name}</h3>
            <p className="text-xs text-[#94a3b8] mt-1">{confirmMission.description}</p>
            <div className="mt-4 space-y-2 text-xs bg-white/5 rounded-lg p-3.5">
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">Custo de entrada</span>
                <span className="font-mono-num font-bold">
                  {confirmMission.entryFee === 0 ? 'GRÁTIS' : formatFichas(confirmMission.entryFee)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">Recompensa alvo</span>
                <span className="font-mono-num font-bold text-[#facc15]">
                  {formatFichas(confirmMission.reward)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8]">Veículo ativo</span>
                <span className="font-semibold text-[#38bdf8]">{activeCar.shortName}</span>
              </div>
            </div>
            <div className="flex gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => setConfirmMission(null)}
                className="flex-1 py-2.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDaily}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Confirmar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
