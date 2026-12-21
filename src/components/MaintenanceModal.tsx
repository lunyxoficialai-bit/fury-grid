import { Volume2, VolumeX, Wrench, X } from 'lucide-react';
import { GRAPHICS_PRESETS } from '../core/graphicsSettings';
import type { GraphicsQuality } from '../core/graphicsSettings';

interface MaintenanceModalProps {
  title: string;
  onClose: () => void;
}

export function MaintenanceModal({ title, onClose }: MaintenanceModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} em manutenção`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#0f151f] border border-white/15 p-6 shadow-2xl text-[#f4f6f9]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-[#2563eb]/20 border border-[#38bdf8]/40 flex items-center justify-center text-[#38bdf8]">
              <Wrench className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold leading-none">{title}</h2>
              <p className="text-[11px] font-semibold text-[#fbbf24] uppercase tracking-wider mt-1">
                Em manutenção
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar aviso"
            className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/14 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-4 text-xs text-[#cbd5e1] leading-relaxed">
          Esta funcionalidade está em manutenção no momento e será liberada em uma próxima atualização do <strong>FURY GRID</strong>.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          Entendi
        </button>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  muted: boolean;
  graphicsQuality: GraphicsQuality;
  onToggleMute: () => void;
  onChangeGraphics: (q: GraphicsQuality) => void;
  onClose: () => void;
}

export function SettingsModal({
  muted,
  graphicsQuality,
  onToggleMute,
  onChangeGraphics,
  onClose,
}: SettingsModalProps) {
  const options: GraphicsQuality[] = ['low', 'high', 'ultra'];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configurações"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-[#0f151f] border border-white/15 p-6 shadow-2xl text-[#f4f6f9]">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-bold">Configurações</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/14 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Graphics Quality Preset Selector */}
        <div className="mb-4">
          <div className="text-[11px] font-display font-bold tracking-widest uppercase text-[#38bdf8] mb-2">
            Qualidade Gráfica do FURY GRID
          </div>
          <div className="space-y-2" role="radiogroup" aria-label="Qualidade gráfica">
            {options.map((id) => {
              const preset = GRAPHICS_PRESETS[id];
              const active = graphicsQuality === id;
              const badgeColor =
                id === 'ultra'
                  ? 'bg-[#14532d] text-[#86efac]'
                  : id === 'high'
                    ? 'bg-[#1e3a8a] text-[#93c5fd]'
                    : 'bg-white/12 text-[#cbd5e1]';
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChangeGraphics(id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#152238] border-[#38bdf8]'
                      : 'bg-white/5 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-white">
                      {preset.label}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${badgeColor}`}>
                      {preset.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#94a3b8] mt-0.5 leading-snug">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-white/6 hover:bg-white/12 text-sm cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            {muted ? <VolumeX className="w-4 h-4 text-[#f87171]" /> : <Volume2 className="w-4 h-4 text-[#38bdf8]" />}
            <span>Áudio das corridas</span>
          </span>
          <span className="text-xs font-bold uppercase text-[#cbd5e1]">
            {muted ? 'Desativado' : 'Ativado'}
          </span>
        </button>

        <p className="mt-4 text-[11px] text-[#94a3b8] leading-relaxed">
          Seu saldo de Fichas de Corrida, veículos adquiridos, qualidade gráfica e veículo ativo são salvos automaticamente neste navegador.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}
