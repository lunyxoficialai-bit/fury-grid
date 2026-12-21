import { Check, Lock, ShoppingBag, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import type { PlayerProgress } from '../core/economy';
import { VEHICLE_CATALOG, formatFichas, formatFichasBare } from '../core/vehicleCatalog';
import type { CatalogVehicle, VehicleModelId } from '../core/vehicleCatalog';
import { VehicleCardArt } from './VehicleCardArt';

interface CarCatalogModalProps {
  progress: PlayerProgress;
  onClose: () => void;
  onPurchase: (carId: VehicleModelId) => { ok: boolean; message: string };
  onSelect: (carId: VehicleModelId) => void;
}

export function CarCatalogModal({
  progress,
  onClose,
  onPurchase,
  onSelect,
}: CarCatalogModalProps) {
  const [tab, setTab] = useState<'owned' | 'buy'>('owned');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [justBoughtId, setJustBoughtId] = useState<VehicleModelId | null>(null);

  const ownedCars = VEHICLE_CATALOG.filter((v) => progress.ownedCarIds.includes(v.id));
  const shopCars = VEHICLE_CATALOG.filter((v) => !progress.ownedCarIds.includes(v.id));
  const displayList = tab === 'owned' ? ownedCars : shopCars;

  const handleBuy = (car: CatalogVehicle) => {
    const res = onPurchase(car.id);
    if (res.ok) {
      setFeedback({ kind: 'success', text: res.message });
      setJustBoughtId(car.id);
      window.setTimeout(() => setJustBoughtId(null), 1600);
    } else {
      setFeedback({ kind: 'error', text: res.message });
    }
  };

  const handleSelect = (car: CatalogVehicle) => {
    onSelect(car.id);
    setFeedback({ kind: 'success', text: `${car.name} definido como veículo ativo.` });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Menu de carros"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4"
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl bg-[#0b1018] border border-white/15 shadow-2xl overflow-hidden text-[#f4f6f9]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0e1522]">
          <div>
            <p className="text-[10px] font-display font-bold tracking-[0.2em] text-[#38bdf8] uppercase">
              FURY GRID · Garagem
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold italic tracking-wide leading-tight">
              MENU DE CARROS
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-[rgba(15,23,42,0.9)] border border-white/15">
              <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#fde047] via-[#eab308] to-[#b45309] text-[#0f172a] font-display text-xs font-extrabold flex items-center justify-center">
                F
              </span>
              <span className="font-mono-num text-sm font-bold text-white" data-testid="catalog-balance">
                {formatFichasBare(progress.balance)}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar menu de carros"
              className="w-9 h-9 rounded-lg bg-white/8 hover:bg-white/16 text-[#cbd5e1] hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-white/10 bg-[#0b1018] flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTab('owned');
                setFeedback(null);
              }}
              aria-pressed={tab === 'owned'}
              className={`px-4 py-2 rounded-md font-display text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer ${
                tab === 'owned'
                  ? 'bg-[#2563eb] text-white'
                  : 'bg-white/6 text-[#94a3b8] hover:text-white hover:bg-white/12'
              }`}
            >
              Meus Carros ({ownedCars.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('buy');
                setFeedback(null);
              }}
              aria-pressed={tab === 'buy'}
              className={`px-4 py-2 rounded-md font-display text-xs font-bold tracking-wider uppercase transition-colors cursor-pointer ${
                tab === 'buy'
                  ? 'bg-[#2563eb] text-white'
                  : 'bg-white/6 text-[#94a3b8] hover:text-white hover:bg-white/12'
              }`}
            >
              Comprar Carros ({shopCars.length})
            </button>
          </div>

          {feedback && (
            <div
              role="status"
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold tracking-wide flex items-center gap-1.5 ${
                feedback.kind === 'error'
                  ? 'bg-[#7f1d1d] border border-[#ef4444]/60 text-[#fecaca]'
                  : 'bg-[#14532d] border border-[#22c55e]/60 text-[#dcfce7]'
              }`}
            >
              {feedback.kind === 'success' && <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>

        {/* Vehicle Cards Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {displayList.length === 0 ? (
            <div className="text-center py-12 text-[#94a3b8]">
              <p className="font-display text-lg font-semibold text-white">
                Todos os veículos do catálogo já foram adquiridos!
              </p>
              <p className="text-xs mt-1">Acesse a aba Meus Carros para selecionar seu veículo ativo.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayList.map((car) => {
                const owned = progress.ownedCarIds.includes(car.id);
                const active = progress.activeCarId === car.id;
                const justBought = justBoughtId === car.id;
                const canAfford = progress.balance >= car.price;

                return (
                  <article
                    key={car.id}
                    className={`rounded-xl border overflow-hidden flex flex-col transition-all ${
                      active
                        ? 'bg-[#111b2e] border-[#38bdf8] shadow-[0_0_20px_rgba(56,189,248,0.22)]'
                        : justBought
                          ? 'bg-[#0f2419] border-[#22c55e] scale-[1.01]'
                          : 'bg-[#111827] border-white/12 hover:border-white/25'
                    }`}
                  >
                    {/* Preview Art Header */}
                    <div className="relative h-[112px] bg-gradient-to-br from-[#162032] via-[#0c121e] to-[#080c14] px-4 py-3 flex items-center justify-center">
                      <VehicleCardArt
                        modelId={car.id}
                        primaryColor={car.primaryColor}
                        accentColor={car.accentColor}
                      />
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-sm bg-black/65 text-[9px] font-bold uppercase tracking-wider text-[#cbd5e1]">
                        {car.categoryLabel}
                      </span>
                      <span
                        className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[9px] font-bold uppercase tracking-wider ${
                          active
                            ? 'bg-[#2563eb] text-white'
                            : owned
                              ? 'bg-[#15803d] text-white'
                              : 'bg-black/70 text-[#fbbf24]'
                        }`}
                      >
                        {owned ? (
                          <>
                            <Check className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>{active ? 'Em Uso' : 'Adquirido'}</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>Bloqueado</span>
                          </>
                        )}
                      </span>
                    </div>

                    {/* Specs & Action */}
                    <div className="p-4 flex flex-col flex-1 gap-3">
                      <div>
                        <h3 className="font-display text-base font-bold text-white leading-tight">
                          {car.name}
                        </h3>
                        <p className="text-[11px] text-[#94a3b8] mt-0.5">
                          {car.drivetrain} · {car.powerLabel}
                        </p>
                      </div>

                      {/* Performance Rating Bars */}
                      <div className="space-y-1.5 text-[10px]">
                        {[
                          { label: 'Velocidade', val: car.stats.speedRating },
                          { label: 'Aceleração', val: car.stats.accelRating },
                          { label: 'Manuseio', val: car.stats.handlingRating },
                        ].map((s) => (
                          <div key={s.label} className="flex items-center gap-2">
                            <span className="w-16 text-[#94a3b8] shrink-0">{s.label}</span>
                            <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#2563eb] to-[#38bdf8]"
                                style={{ width: `${s.val}%` }}
                              />
                            </div>
                            <span className="font-mono-num w-6 text-right text-[#e2e8f0]">
                              {s.val}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-2 mt-auto border-t border-white/10">
                        <div>
                          <span className="block text-[9px] uppercase tracking-wider text-[#94a3b8]">
                            {car.modelReady ? 'Modelo 3D nativo' : 'Modelo pendente'}
                          </span>
                          <span className="font-mono-num text-sm font-bold text-[#facc15]">
                            {car.price === 0 ? 'GRÁTIS' : formatFichas(car.price)}
                          </span>
                        </div>

                        {owned ? (
                          <button
                            type="button"
                            disabled={active}
                            onClick={() => handleSelect(car)}
                            className={`px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${
                              active
                                ? 'bg-white/10 text-[#93c5fd] cursor-default'
                                : 'bg-[#2563eb] hover:bg-[#1d4ed8] text-white cursor-pointer'
                            }`}
                          >
                            {active ? 'Selecionado' : 'Selecionar'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleBuy(car)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                              canAfford
                                ? 'bg-[#eab308] hover:bg-[#ca8a04] text-[#0f172a]'
                                : 'bg-white/10 hover:bg-white/16 text-[#cbd5e1]'
                            }`}
                          >
                            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Comprar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
