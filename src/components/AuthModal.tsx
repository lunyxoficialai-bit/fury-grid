import { useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, Mail, ShieldCheck, User, X } from 'lucide-react';
import {
  sendPasswordResetEmail,
  signInWithEmail,
  signUpWithEmail,
} from '../online/AuthSystem';

type AuthMode = 'login' | 'signup' | 'forgot';

interface AuthModalProps {
  initialMode?: AuthMode;
  supabaseConfigured: boolean;
  onSuccess: () => void;
  onClose: () => void;
}

export function AuthModal({
  initialMode = 'login',
  supabaseConfigured,
  onSuccess,
  onClose,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [pilotName, setPilotName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setFeedback(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFeedback(null);
    setBusy(true);

    try {
      if (mode === 'login') {
        const res = await signInWithEmail(email, password);
        if (res.ok) {
          setFeedback({ kind: 'success', text: res.message });
          onSuccess();
        } else {
          setFeedback({ kind: 'error', text: res.message });
        }
      } else if (mode === 'signup') {
        const res = await signUpWithEmail({
          pilotName,
          email,
          password,
          confirmPassword,
          acceptedTerms,
        });
        if (res.ok) {
          setFeedback({ kind: 'success', text: res.message });
          if (!res.needsEmailConfirmation) {
            onSuccess();
          }
        } else {
          setFeedback({ kind: 'error', text: res.message });
        }
      } else {
        const res = await sendPasswordResetEmail(email);
        setFeedback({ kind: res.ok ? 'success' : 'error', text: res.message });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Autenticação Fury Grid Online"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-[#0d131d] border border-white/15 shadow-2xl overflow-hidden text-[#f4f6f9]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#0b1220] to-[#111c30] border-b border-white/12">
          <div>
            <div className="font-display text-[11px] font-bold tracking-[0.22em] text-[#38bdf8] uppercase">
              FURY GRID · CONTA ONLINE
            </div>
            <h2 className="font-display text-2xl font-extrabold italic tracking-wide text-white leading-tight">
              {mode === 'login' ? 'ENTRAR NA CONTA' : mode === 'signup' ? 'CRIAR CONTA' : 'RECUPERAR SENHA'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar autenticação"
            className="w-9 h-9 rounded-lg bg-white/6 hover:bg-white/14 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6">
          {!supabaseConfigured && (
            <div className="mb-4 rounded-lg bg-amber-500/12 border border-amber-400/35 p-3 text-xs text-amber-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
              <div>
                <p className="font-semibold">Supabase Auth não configurado neste ambiente.</p>
                <p className="mt-1 opacity-90">
                  Configure <strong>VITE_SUPABASE_URL</strong> e <strong>VITE_SUPABASE_ANON_KEY</strong> nas variáveis de ambiente para ativar cadastro e login reais por e-mail e senha.
                </p>
              </div>
            </div>
          )}

          <p className="text-xs text-[#94a3b8] mb-4 leading-relaxed">
            Use seu endereço de e-mail (ex: Gmail) e crie uma senha exclusiva para o FURY GRID. Não utilizamos login com conta Google.
          </p>

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            {mode === 'signup' && (
              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#cbd5e1]">
                  Nome de piloto
                </span>
                <div className="mt-1 relative">
                  <User className="w-4 h-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    value={pilotName}
                    onChange={(e) => setPilotName(e.target.value)}
                    placeholder="Ex: Senna_BR"
                    maxLength={24}
                    autoComplete="username"
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#070b12] border border-white/15 focus:border-[#38bdf8] focus:outline-none text-sm text-white"
                  />
                </div>
              </label>
            )}

            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#cbd5e1]">
                Endereço de e-mail
              </span>
              <div className="mt-1 relative">
                <Mail className="w-4 h-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seuemail@gmail.com"
                  autoComplete="email"
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#070b12] border border-white/15 focus:border-[#38bdf8] focus:outline-none text-sm text-white"
                />
              </div>
            </label>

            {mode !== 'forgot' && (
              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#cbd5e1]">
                  Senha do FURY GRID
                </span>
                <div className="mt-1 relative">
                  <KeyRound className="w-4 h-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Mínimo 8 caracteres (letras e números)' : 'Digite sua senha'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#070b12] border border-white/15 focus:border-[#38bdf8] focus:outline-none text-sm text-white"
                  />
                </div>
              </label>
            )}

            {mode === 'signup' && (
              <>
                <label className="block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#cbd5e1]">
                    Confirmar senha
                  </span>
                  <div className="mt-1 relative">
                    <ShieldCheck className="w-4 h-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita sua senha"
                      autoComplete="new-password"
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#070b12] border border-white/15 focus:border-[#38bdf8] focus:outline-none text-sm text-white"
                    />
                  </div>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-[#cbd5e1] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 accent-[#2563eb] w-4 h-4 rounded"
                  />
                  <span>
                    Aceito os termos de uso do FURY GRID e entendo que meu nome de piloto será público nas corridas online (meu e-mail permanece privado).
                  </span>
                </label>
              </>
            )}

            {feedback && (
              <div
                role="status"
                className={`rounded-lg p-3 text-xs flex items-start gap-2 border ${
                  feedback.kind === 'error'
                    ? 'bg-red-500/12 border-red-400/35 text-red-200'
                    : 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                }`}
              >
                {feedback.kind === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !supabaseConfigured}
              className="w-full h-11 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:bg-white/12 disabled:text-white/45 text-white font-display text-sm font-bold tracking-wider uppercase transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {busy
                ? 'Processando...'
                : mode === 'login'
                  ? 'Entrar'
                  : mode === 'signup'
                    ? 'Criar conta'
                    : 'Enviar link de recuperação'}
            </button>
          </form>

          {/* Navigation links between Login, Signup & Forgot Password */}
          <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            {mode === 'login' ? (
              <>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-[#94a3b8] hover:text-white cursor-pointer"
                >
                  Esqueci minha senha
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-[#38bdf8] hover:text-[#7dd3fc] font-semibold cursor-pointer"
                >
                  Criar conta
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-[#38bdf8] hover:text-[#7dd3fc] font-semibold cursor-pointer"
              >
                Voltar para Entrar
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
