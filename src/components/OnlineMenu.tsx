import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Car,
  Globe,
  LogOut,
  Play,
  RefreshCw,
  Shield,
  Trophy,
  User,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { formatFichasBare, getCatalogVehicle } from '../core/vehicleCatalog';
import { signOutAccount } from '../online/AuthSystem';
import { updatePilotNameOnline } from '../online/CloudSaveSystem';
import { getConnectionLabel } from '../online/ConnectionManager';
import type { ConnectionStatusInfo } from '../online/ConnectionManager';
import { fetchRealOnlineStatus } from '../online/MatchmakingSystem';
import type { OnlinePlayerProfile } from '../online/PlayerProfile';
import { getOnlineConfigStatus } from '../online/supabaseClient';
import { ONLINE_MAX_PLAYERS } from '../shared/onlineProtocol';
import type { OnlineRoomSnapshot, OnlineServerStatus } from '../shared/onlineProtocol';
import { AuthModal } from './AuthModal';

type OnlineTab = 'hub' | 'profile';

interface OnlineMenuProps {
  profile: OnlinePlayerProfile | null;
  profileLoading: boolean;
  connectionStatus: ConnectionStatusInfo;
  roomSnapshot: OnlineRoomSnapshot | null;
  localSessionId: string | null;
  onJoinQuickMatch: () => Promise<{ ok: boolean; message: string }>;
  onCancelMatchmaking: () => Promise<void>;
  onRefreshProfile: () => Promise<void>;
  onClose: () => void;
}

export function OnlineMenu({
  profile,
  profileLoading,
  connectionStatus,
  roomSnapshot,
  localSessionId,
  onJoinQuickMatch,
  onCancelMatchmaking,
  onRefreshProfile,
  onClose,
}: OnlineMenuProps) {
  const cfg = getOnlineConfigStatus();
  const [tab, setTab] = useState<OnlineTab>('hub');
  const [showAuth, setShowAuth] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('login');
  const [serverStatus, setServerStatus] = useState<OnlineServerStatus | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [nameMsg, setNameMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  const refreshStatus = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const st = await fetchRealOnlineStatus();
      setServerStatus(st);
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const handleQuickMatch = async () => {
    setActionError(null);
    if (!profile) {
      setAuthInitialMode('login');
      setShowAuth(true);
      return;
    }
    setJoining(true);
    try {
      const res = await onJoinQuickMatch();
      if (!res.ok) setActionError(res.message);
    } finally {
      setJoining(false);
    }
  };

  const handleSavePilotName = async () => {
    setNameMsg(null);
    const res = await updatePilotNameOnline(nameDraft);
    if (res.ok) {
      setNameMsg({ kind: 'success', text: res.message });
      setEditingName(false);
      await onRefreshProfile();
    } else {
      setNameMsg({ kind: 'error', text: res.message });
    }
  };

  const handleLogout = async () => {
    await onCancelMatchmaking();
    await signOutAccount();
    await onRefreshProfile();
    setTab('hub');
  };

  const inPreparationRoom =
    roomSnapshot && (roomSnapshot.phase === 'waiting' || roomSnapshot.phase === 'prep_countdown');

  const isFullyConfigured = cfg.supabaseConfigured && cfg.multiplayerConfigured;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="FURY GRID Online"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#06090f]/92 p-4"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl bg-[#0c121c] border border-white/15 shadow-2xl overflow-hidden text-[#f4f6f9]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#090f19] via-[#101c30] to-[#0a1220] border-b border-white/12 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#2563eb]/20 border border-[#38bdf8]/40 flex items-center justify-center text-[#38bdf8]">
              <Globe className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="font-display text-[11px] font-bold tracking-[0.22em] text-[#38bdf8] uppercase">
                MULTIPLAYER REAL · SERVIDOR AUTORITATIVO
              </div>
              <h2 className="font-display text-2xl font-extrabold italic tracking-wide text-white leading-none">
                FURY GRID ONLINE
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {profile && (
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-md bg-white/6 border border-white/12 text-xs">
                <span className="w-5 h-5 rounded-full bg-[#eab308] text-[#0f172a] font-display font-extrabold text-[11px] flex items-center justify-center">
                  F
                </span>
                <span className="font-mono-num font-bold text-white">
                  {formatFichasBare(profile.balance)}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Voltar ao Lobby"
              className="w-9 h-9 rounded-lg bg-white/6 hover:bg-white/14 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 bg-[#090e16] border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('hub')}
              aria-pressed={tab === 'hub'}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                tab === 'hub' ? 'bg-[#2563eb] text-white' : 'bg-white/6 text-[#cbd5e1] hover:bg-white/12'
              }`}
            >
              Jogar Online
            </button>
            <button
              type="button"
              onClick={() => {
                if (!profile) {
                  setAuthInitialMode('login');
                  setShowAuth(true);
                } else {
                  setTab('profile');
                }
              }}
              aria-pressed={tab === 'profile'}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                tab === 'profile' ? 'bg-[#2563eb] text-white' : 'bg-white/6 text-[#cbd5e1] hover:bg-white/12'
              }`}
            >
              Meu Perfil
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5 text-[#cbd5e1]">
              {connectionStatus.state === 'connected' || serverStatus?.online ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
              )}
              <span>
                {connectionStatus.state === 'connected'
                  ? `Conectado${connectionStatus.pingMs ? ` · ${connectionStatus.pingMs} ms` : ''}`
                  : getConnectionLabel(
                      !isFullyConfigured ? 'unconfigured' : connectionStatus.state,
                    )}
              </span>
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Missing Environment Notice (honest — never fakes multiplayer!) */}
          {!isFullyConfigured && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 p-4 text-xs text-amber-100 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-amber-300">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Infraestrutura externa ainda não configurada neste ambiente</span>
              </div>
              <p className="leading-relaxed opacity-95">
                Para garantir conexões multiplayer 100% reais entre jogadores na internet (sem bots disfarçados ou simulação local), o modo ONLINE exige o projeto Supabase (Auth + PostgreSQL) e o servidor Colyseus em execução com as seguintes variáveis configuradas:
              </p>
              <div className="flex flex-wrap gap-2 pt-1 font-mono-num text-[11px]">
                {cfg.missingVars.map((v) => (
                  <span key={v} className="px-2 py-1 rounded bg-black/40 border border-amber-300/30 text-amber-200">
                    {v}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* LIVE PREPARATION ROOM (when joined into a real Colyseus RaceRoom) */}
          {inPreparationRoom && roomSnapshot ? (
            <div className="rounded-xl bg-[#090e16] border border-[#38bdf8]/40 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-[#38bdf8]">
                    SALA DE PREPARAÇÃO · {roomSnapshot.trackName}
                  </div>
                  <h3 className="font-display text-2xl font-extrabold italic text-white">
                    {roomSnapshot.phase === 'prep_countdown'
                      ? `LARGADA EM ${Math.ceil(roomSnapshot.prepCountdownSec)}s`
                      : 'AGUARDANDO PILOTOS REAIS'}
                  </h3>
                </div>
                <div className="text-right">
                  <div className="font-mono-num text-xl font-bold text-white">
                    {roomSnapshot.players.length} / {ONLINE_MAX_PLAYERS}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-[#94a3b8]">
                    {ONLINE_MAX_PLAYERS - roomSnapshot.players.length} vagas disponíveis
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {roomSnapshot.players.map((p) => {
                  const car = getCatalogVehicle(p.vehicleId);
                  const isMe = p.sessionId === localSessionId;
                  return (
                    <div
                      key={p.sessionId}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border ${
                        isMe
                          ? 'bg-[#13233d] border-[#38bdf8]/65'
                          : 'bg-white/4 border-white/12'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-bold text-white truncate">
                            {p.pilotName}
                          </span>
                          {isMe && (
                            <span className="px-1.5 py-0.5 rounded bg-[#2563eb] text-[9px] font-bold uppercase">
                              Você
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#94a3b8] truncate">
                          {car.name} · Nível {p.level}
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <div
                          className={`text-[10px] font-bold uppercase ${
                            p.reconnecting ? 'text-amber-300' : p.connected ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {p.reconnecting ? 'Reconectando' : p.connected ? 'Conectado' : 'Offline'}
                        </div>
                        <div className="font-mono-num text-[10px] text-[#94a3b8]">
                          {p.pingMs > 0 ? `${p.pingMs} ms` : '—'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                <p className="text-xs text-[#94a3b8]">
                  A partida inicia automaticamente quando houver pelo menos <strong>2 pilotos reais</strong>. Nenhum bot é adicionado.
                </p>
                <button
                  type="button"
                  onClick={() => void onCancelMatchmaking()}
                  className="px-4 py-2 rounded-lg bg-red-600/85 hover:bg-red-600 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Cancelar busca
                </button>
              </div>
            </div>
          ) : tab === 'hub' ? (
            <>
              {/* Status cards row (real server data only — zero fake numbers!) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#090e16] border border-white/12 p-4">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#94a3b8]">
                    <span>Status da conexão</span>
                    <button
                      type="button"
                      onClick={() => void refreshStatus()}
                      aria-label="Atualizar status do servidor"
                      className="text-[#38bdf8] hover:text-white cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                  <div className="mt-2 font-display text-lg font-bold text-white">
                    {serverStatus?.online
                      ? 'Servidor Online'
                      : !cfg.multiplayerConfigured
                        ? 'Não configurado'
                        : 'Indisponível'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#94a3b8]">
                    {serverStatus?.message ?? 'Verificando servidor...'}
                  </div>
                </div>

                <div className="rounded-xl bg-[#090e16] border border-white/12 p-4">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#94a3b8]">
                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Jogadores online</span>
                  </div>
                  <div className="mt-2 font-mono-num text-2xl font-bold text-white">
                    {serverStatus?.online && serverStatus.connectedPlayers !== null
                      ? serverStatus.connectedPlayers
                      : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#94a3b8]">
                    {serverStatus?.online
                      ? `${serverStatus.activeRooms ?? 0} sala(s) ativa(s) em tempo real`
                      : 'Sem conexão com dados reais'}
                  </div>
                </div>

                <div className="rounded-xl bg-[#090e16] border border-white/12 p-4">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#94a3b8]">
                    <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sua conta</span>
                  </div>
                  <div className="mt-2 font-display text-lg font-bold text-white truncate">
                    {profileLoading ? 'Carregando...' : profile ? profile.pilotName : 'Não conectado'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#94a3b8]">
                    {profile ? `Nível ${profile.level} · ${profile.wins} vitória(s)` : 'Entre com e-mail e senha'}
                  </div>
                </div>
              </div>

              {actionError && (
                <div className="rounded-lg bg-red-500/12 border border-red-400/35 p-3 text-xs text-red-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Primary Quick Match Card */}
              <div className="rounded-xl bg-gradient-to-br from-[#0f1d36] via-[#0c1526] to-[#090e16] border border-[#38bdf8]/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="inline-block px-2 py-0.5 rounded bg-[#2563eb] text-[10px] font-bold tracking-widest uppercase text-white">
                    Partida Rápida · Até 8 jogadores
                  </span>
                  <h3 className="font-display text-2xl font-extrabold italic text-white leading-tight">
                    CIRCUITO DE TESTES 01
                  </h3>
                  <p className="text-xs text-[#cbd5e1] max-w-lg leading-relaxed">
                    Corrida pública 3D com física autoritativa no servidor, seu carro oficial da garagem e ranking sincronizado apenas com pilotos humanos reais.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={joining || !isFullyConfigured}
                  onClick={() => void handleQuickMatch()}
                  className="shrink-0 flex items-center justify-center gap-2.5 px-6 h-12 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:bg-white/12 disabled:text-white/45 text-white font-display text-base font-extrabold italic uppercase tracking-wider shadow-lg cursor-pointer disabled:cursor-not-allowed"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>{joining ? 'Buscando...' : 'PARTIDA RÁPIDA'}</span>
                </button>
              </div>

              {/* Auth CTA when not signed in */}
              {!profile && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/4 border border-white/12 px-5 py-4">
                  <div className="text-xs text-[#cbd5e1]">
                    <p className="font-semibold text-white">Acesse com sua conta FURY GRID</p>
                    <p className="text-[#94a3b8] mt-0.5">
                      Cadastro e login por e-mail (ex: Gmail) e senha própria — sem login com Google.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthInitialMode('signup');
                        setShowAuth(true);
                      }}
                      className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/18 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                      Criar conta
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthInitialMode('login');
                        setShowAuth(true);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                      Entrar
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : profile ? (
            /* MY PROFILE TAB */
            <div className="space-y-4">
              <div className="rounded-xl bg-[#090e16] border border-white/12 p-5 flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-full bg-[#1d4ed8]/30 border border-[#38bdf8]/45 flex items-center justify-center text-[#38bdf8]">
                    <User className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div>
                    {editingName ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={nameDraft}
                          onChange={(e) => setNameDraft(e.target.value)}
                          maxLength={24}
                          className="h-8 px-2.5 rounded bg-[#070b12] border border-[#38bdf8] text-sm text-white"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSavePilotName()}
                          className="px-3 h-8 rounded bg-[#2563eb] text-xs font-bold text-white cursor-pointer"
                        >
                          Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingName(false)}
                          className="px-2 h-8 rounded bg-white/10 text-xs text-white cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5">
                        <h3 className="font-display text-2xl font-extrabold italic text-white leading-none">
                          {profile.pilotName}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setNameDraft(profile.pilotName);
                            setNameMsg(null);
                            setEditingName(true);
                          }}
                          className="text-[10px] font-bold uppercase text-[#38bdf8] hover:underline cursor-pointer"
                        >
                          Alterar nome
                        </button>
                      </div>
                    )}
                    {nameMsg && (
                      <p className={`text-[11px] mt-1 ${nameMsg.kind === 'error' ? 'text-red-300' : 'text-emerald-300'}`}>
                        {nameMsg.text}
                      </p>
                    )}
                    <p className="text-xs text-[#94a3b8] mt-1">
                      ID: <span className="font-mono-num text-[#cbd5e1]">{profile.id}</span>
                    </p>
                    <p className="text-xs text-[#94a3b8]">
                      E-mail privado (oculto no ranking): <span className="text-[#cbd5e1]">{profile.privateEmail}</span>
                    </p>
                    <p className="text-[11px] text-[#64748b] mt-0.5">
                      Cadastro em {new Date(profile.createdAt).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/8 hover:bg-red-600/80 text-xs font-bold uppercase tracking-wider text-white cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sair da conta</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Nível / XP', value: `${profile.level}`, sub: `${profile.xp} XP`, icon: Shield },
                  { label: 'Fichas Online', value: `F ${formatFichasBare(profile.balance)}`, sub: 'Validado no banco', icon: Trophy },
                  { label: 'Vitórias / Corridas', value: `${profile.wins} / ${profile.racesPlayed}`, sub: `Melhor: ${profile.bestPosition ? `${profile.bestPosition}º` : '—'}`, icon: Trophy },
                  { label: 'Garagem Online', value: `${profile.ownedCarIds.length}`, sub: getCatalogVehicle(profile.activeCarId).shortName, icon: Car },
                ].map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div key={stat.label} className="rounded-lg bg-[#090e16] border border-white/12 p-3.5">
                      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#94a3b8]">
                        <Icon className="w-3 h-3" aria-hidden="true" />
                        <span>{stat.label}</span>
                      </div>
                      <div className="mt-1.5 font-mono-num text-lg font-bold text-white">{stat.value}</div>
                      <div className="text-[11px] text-[#94a3b8] truncate">{stat.sub}</div>
                    </div>
                  );
                })}
              </div>

              {profile.recentRaces.length > 0 && (
                <div className="rounded-xl bg-[#090e16] border border-white/12 p-4">
                  <h4 className="font-display text-sm font-bold uppercase tracking-wider text-[#cbd5e1] mb-2">
                    Últimas corridas online
                  </h4>
                  <div className="space-y-1.5">
                    {profile.recentRaces.slice(0, 6).map((r) => (
                      <div
                        key={r.raceId}
                        className="flex items-center justify-between px-3 py-2 rounded bg-white/4 text-xs"
                      >
                        <span className="font-mono-num font-bold text-[#38bdf8]">{r.position}º lugar</span>
                        <span className="text-[#cbd5e1]">{getCatalogVehicle(r.vehicleId).shortName}</span>
                        <span className="font-mono-num text-white">+F {formatFichasBare(r.rewardFichas)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3 bg-[#090e16] border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Voltar ao Lobby</span>
          </button>
          <span className="text-[11px] text-[#94a3b8]">
            Modo Local e Garagem 3D permanecem intactos
          </span>
        </div>
      </div>

      {showAuth && (
        <AuthModal
          initialMode={authInitialMode}
          supabaseConfigured={cfg.supabaseConfigured}
          onSuccess={() => {
            setShowAuth(false);
            void onRefreshProfile();
          }}
          onClose={() => setShowAuth(false)}
        />
      )}
    </div>
  );
}
