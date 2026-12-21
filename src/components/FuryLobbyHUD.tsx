import {
  Car,
  ChevronRight,
  Flag,
  Globe,
  LogOut,
  Plus,
  Radio,
  Settings,
  ShoppingCart,
  Trophy,
  User,
} from 'lucide-react';
import { getXpForNextLevel } from '../core/economy';
import type { PlayerProgress } from '../core/economy';
import { formatFichasBare, getCatalogVehicle } from '../core/vehicleCatalog';
import { VehicleCardArt } from './VehicleCardArt';

interface FuryLobbyHUDProps {
  progress: PlayerProgress;
  onStartRace: () => void;
  onOpenOnline: () => void;
  onOpenCars: () => void;
  onOpenMissions: () => void;
  onOpenMundial: () => void;
  onOpenMaintenance: (featureTitle: string) => void;
  onOpenSettings: () => void;
}

export function FuryLobbyHUD({
  progress,
  onStartRace,
  onOpenOnline,
  onOpenCars,
  onOpenMissions,
  onOpenMundial,
  onOpenMaintenance,
  onOpenSettings,
}: FuryLobbyHUDProps) {
  const activeCar = getCatalogVehicle(progress.activeCarId);
  const xpNeeded = getXpForNextLevel(progress.level);
  const xpPct = Math.max(0, Math.min(100, Math.round((progress.xp / xpNeeded) * 100)));

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 isolate select-none flex flex-col justify-between"
      style={{ transform: 'translateZ(0)' }}
    >
      {/* Subtle Top & Left Edge Scrims for crisp motorsport legibility over the live 3D garage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[440px] bg-gradient-to-r from-[rgba(7,11,18,0.82)] via-[rgba(7,11,18,0.34)] to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-[120px] bg-gradient-to-b from-[rgba(7,11,18,0.74)] to-transparent"
      />

      {/* TOP BAR: FURY GRID LOGO (left) | GOLD FICHAS + PLAYER + SETTINGS (right) */}
      <header className="relative z-10 flex items-start justify-between px-6 pt-5">
        {/* FURY GRID Brand Identity matching reference image */}
        <div className="flex flex-col">
          <div className="flex items-baseline font-display font-extrabold italic tracking-tight leading-none text-4xl sm:text-[46px] drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]">
            <span className="text-white">FURY</span>
            <span className="ml-1 bg-gradient-to-r from-[#60a5fa] via-[#2563eb] to-[#1d4ed8] bg-clip-text text-transparent">
              GRID
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[10px] sm:text-[11px] font-semibold tracking-[0.28em] text-[#d8e4f2] uppercase drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            <span className="w-5 h-[1px] bg-[#3b82f6]" aria-hidden="true" />
            <span>Real Racing Experience</span>
            <span className="w-5 h-[1px] bg-[#3b82f6]" aria-hidden="true" />
          </div>
        </div>

        {/* Right Header Cluster: Fichas Balance + Player Card + Settings */}
        <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-3">
          {/* Fichas de Corrida (F) Balance Chip */}
          <div className="flex items-center h-11 rounded-md bg-[rgba(10,15,24,0.9)] border border-white/18 shadow-lg overflow-hidden">
            <div className="flex items-center gap-2 px-3">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-full bg-gradient-to-br from-[#fde047] via-[#eab308] to-[#b45309] text-[#0f172a] font-display text-sm font-extrabold flex items-center justify-center shadow-inner"
              >
                F
              </span>
              <span
                className="font-mono-num text-base font-bold text-white tracking-tight"
                data-testid="lobby-balance"
              >
                {formatFichasBare(progress.balance)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenMaintenance('Loja de Fichas')}
              aria-label="Adicionar Fichas de Corrida"
              className="h-full w-9 bg-[#2563eb] hover:bg-[#1d4ed8] text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
            </button>
          </div>

          {/* Player Card */}
          <div className="hidden sm:flex items-center gap-2.5 h-11 px-3 rounded-md bg-[rgba(10,15,24,0.9)] border border-white/18 shadow-lg min-w-[178px]">
            <div className="w-7 h-7 rounded-full bg-[#334155] border border-white/25 flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-[#cbd5e1]" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 leading-none">
                <span className="text-xs font-semibold text-white truncate">Jogador</span>
                <span className="font-mono-num text-[9px] text-[#94a3b8]">
                  {progress.xp.toLocaleString('pt-BR')} / {xpNeeded.toLocaleString('pt-BR')}
                </span>
              </div>
              <div className="text-[10px] text-[#94a3b8] leading-tight mt-0.5">
                Nível {progress.level}
              </div>
              <div className="mt-0.5 h-1 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#2563eb] to-[#38bdf8]"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Settings Gear */}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Configurações"
            className="w-11 h-11 rounded-md bg-[rgba(10,15,24,0.9)] hover:bg-[rgba(22,31,46,0.95)] border border-white/18 text-[#e2e8f0] hover:text-white flex items-center justify-center shadow-lg transition-colors cursor-pointer"
          >
            <Settings className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* MIDDLE AREA: LEFT MENU STACK + RIGHT PROMO CARD */}
      <div className="relative z-20 flex-1 flex items-center justify-between px-6 py-4">
        {/* Left Vertical Menu Stack matching image_b71e86f3.png */}
        <nav aria-label="Menu principal" className="pointer-events-auto flex flex-col gap-2 w-[288px] sm:w-[304px]" style={{ transform: 'translateZ(0)' }}>
          {/* Primary Blue Button: CORRIDA */}
          <button
            type="button"
            onClick={onStartRace}
            className="group relative flex items-center gap-3.5 px-4 py-3.5 rounded-lg bg-gradient-to-r from-[#2563eb] via-[#1d4ed8] to-[#1e40af] hover:from-[#3b82f6] hover:to-[#1d4ed8] border border-[#93c5fd]/65 shadow-[0_8px_28px_rgba(37,99,235,0.5)] text-left transition-transform duration-150 hover:translate-x-1 cursor-pointer -skew-x-6"
          >
            <div className="skew-x-6 flex items-center gap-3.5 w-full">
              <div className="w-10 h-10 flex items-center justify-center text-white shrink-0">
                <Flag className="w-7 h-7 stroke-[2.2]" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-display text-2xl font-extrabold italic tracking-wide text-white leading-none">
                  CORRIDA
                </div>
                <div className="text-[11px] text-[#dbeafe] mt-1 truncate">
                  Entre na pista e mostre seu talento!
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-white/90 group-hover:translate-x-0.5 transition-transform shrink-0" aria-hidden="true" />
            </div>
          </button>

          {/* Secondary Menu Items */}
          {[
            {
              id: 'online',
              label: 'ONLINE',
              sub: 'Multiplayer real pela internet',
              icon: Radio,
              action: onOpenOnline,
              highlight: true,
            },
            {
              id: 'cars',
              label: 'CARROS',
              sub: 'Sua coleção de veículos',
              icon: Car,
              action: onOpenCars,
            },
            {
              id: 'missions',
              label: 'MISSÕES',
              sub: 'Desafios e recompensas',
              icon: Trophy,
              action: onOpenMissions,
            },
            {
              id: 'mundial',
              label: 'MUNDIAL',
              sub: 'Compita no campeonato global',
              icon: Globe,
              action: onOpenMundial,
            },
            {
              id: 'shop',
              label: 'LOJA',
              sub: 'Compre habilidades e acessórios',
              icon: ShoppingCart,
              action: () => onOpenMaintenance('Loja de Habilidades e Acessórios'),
            },
            {
              id: 'exit',
              label: 'SAIR',
              sub: 'Feche o jogo',
              icon: LogOut,
              action: () => onOpenMaintenance('Encerrar Sessão'),
            },
          ].map((item) => {
            const Icon = item.icon;
            const isOnline = 'highlight' in item && item.highlight;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                data-testid={item.id === 'online' ? 'lobby-online-btn' : undefined}
                className={`group flex items-center px-4 py-2 rounded-lg text-left transition-transform duration-150 hover:translate-x-1 cursor-pointer -skew-x-6 shadow-lg border ${
                  isOnline
                    ? 'bg-[rgba(10,24,44,0.92)] hover:bg-[rgba(14,36,66,0.96)] border-[#38bdf8]/55 hover:border-[#38bdf8]'
                    : 'bg-[rgba(11,16,24,0.88)] hover:bg-[rgba(20,30,46,0.96)] border-white/18 hover:border-[#60a5fa]/65'
                }`}
              >
                <div className="skew-x-6 flex items-center gap-3.5 w-full">
                  <div
                    className={`w-9 h-8 flex items-center justify-center shrink-0 ${
                      isOnline ? 'text-[#38bdf8]' : 'text-[#f1f5f9]'
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-display text-lg font-bold italic tracking-wider text-white leading-none">
                      {item.label}
                    </div>
                    <div className="text-[10.5px] text-[#94a3b8] mt-0.5 truncate">
                      {item.sub}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94a3b8] group-hover:text-white group-hover:translate-x-0.5 transition-transform shrink-0" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </nav>

        {/* Right Promo Banner Card (ACELERE SEUS LIMITES) */}
        <button
          type="button"
          onClick={onStartRace}
          aria-label="Acelere seus limites — iniciar corrida"
          className="pointer-events-auto hidden lg:block relative w-[290px] h-[164px] rounded-xl overflow-hidden border border-[#38bdf8]/45 shadow-[0_12px_32px_rgba(0,0,0,0.55)] -skew-x-3 hover:border-[#38bdf8] transition-colors cursor-pointer self-start mt-6 transform-gpu"
        >
          <img
            src="/assets/aistudio/image_d70afcf9.png"
            alt="Corrida em alta velocidade"
            className="w-full h-full object-cover scale-105 skew-x-3"
          />
          <div className="absolute inset-0 bg-gradient-to-tr from-[#060b14]/92 via-[#0c1f3d]/55 to-transparent" />
          <div className="absolute bottom-3.5 left-4 right-4 text-left skew-x-3">
            <div className="font-display text-2xl font-extrabold italic leading-none text-white drop-shadow">
              ACELERE
            </div>
            <div className="font-display text-xl font-extrabold italic leading-none text-[#38bdf8] drop-shadow mt-0.5">
              SEUS LIMITES
            </div>
          </div>
        </button>
      </div>

      {/* BOTTOM BAR: ACTIVE CAR CARD (left) | MOTTO BANNER (right) */}
      <div className="relative z-10 flex flex-col">
        <div className="flex items-end justify-between px-6 pb-3 gap-4">
          {/* Active Car Card */}
          <button
            type="button"
            onClick={onOpenCars}
            className="pointer-events-auto flex items-center gap-3.5 px-4 py-2 rounded-lg bg-[rgba(10,15,24,0.92)] hover:bg-[rgba(18,27,42,0.96)] border border-white/22 hover:border-[#38bdf8]/70 shadow-xl transition-colors cursor-pointer -skew-x-6"
          >
            <div className="skew-x-6 flex items-center gap-3">
              <div className="w-[102px] h-[42px] shrink-0">
                <VehicleCardArt
                  modelId={activeCar.id}
                  primaryColor={activeCar.primaryColor}
                  accentColor={activeCar.accentColor}
                />
              </div>
              <div className="text-left">
                <div
                  className="font-display text-sm sm:text-base font-extrabold italic uppercase text-white tracking-wide leading-tight"
                  data-testid="active-car-name"
                >
                  {activeCar.name}
                </div>
                <span className="mt-1 inline-block px-2 py-0.5 rounded-sm bg-[#2563eb] text-[9px] font-bold tracking-[0.14em] uppercase text-white">
                  Seu carro atual
                </span>
              </div>
            </div>
          </button>

          {/* Bottom-Right Diagonal Motto Banner */}
          <div className="hidden md:flex items-center px-7 py-2.5 bg-gradient-to-r from-[rgba(7,11,18,0.95)] via-[rgba(11,20,36,0.96)] to-[#0f172a] border-t-2 border-l-2 border-[#2563eb] -skew-x-12 mr-2 shadow-2xl">
            <span className="skew-x-12 font-display text-xl lg:text-2xl font-extrabold italic tracking-wider uppercase whitespace-nowrap">
              <span className="text-white">CORRA. </span>
              <span className="text-[#e2e8f0]">EVOLUA. </span>
              <span className="text-[#38bdf8]">CONQUISTE.</span>
            </span>
          </div>
        </div>

        {/* Clean Carbon Footer Strip (Zero fake online stats) */}
        <div className="flex items-center justify-between px-6 py-1.5 bg-[rgba(6,9,14,0.96)] border-t border-white/10 text-[10px] text-[#94a3b8]">
          <span className="flex items-center gap-2">
            <span className="inline-block w-3 h-1.5 bg-[#2563eb] -skew-x-12" />
            <span className="inline-block w-3 h-1.5 bg-[#38bdf8] -skew-x-12" />
            <span className="inline-block w-3 h-1.5 bg-white/30 -skew-x-12" />
            <span className="ml-2 uppercase tracking-widest">Circuito de Testes 01 · Arraste para girar a câmera</span>
          </span>
          <span className="font-mono-num uppercase tracking-wider text-[#cbd5e1]">
            Modo Local · Solo
          </span>
        </div>
      </div>
    </div>
  );
}
