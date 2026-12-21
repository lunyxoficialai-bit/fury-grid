import type { Session, User } from '@supabase/supabase-js';
import { isValidPilotName } from '../shared/onlineProtocol';
import { getSupabaseClient } from './supabaseClient';

export interface AuthActionResult {
  ok: boolean;
  message: string;
  needsEmailConfirmation?: boolean;
  user?: User | null;
  session?: Session | null;
  retryAfterSec?: number;
}

export interface SignUpParams {
  pilotName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}

export function isValidEmail(email: string): boolean {
  const clean = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) && clean.length <= 254;
}

export function validatePasswordStrength(password: string): { ok: boolean; error?: string } {
  if (password.length < 8) {
    return { ok: false, error: 'A senha precisa ter pelo menos 8 caracteres.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { ok: false, error: 'A senha deve conter letras e números.' };
  }
  return { ok: true };
}

/**
 * Pure client-side login attempt throttle (complements Supabase Auth server rate limiting).
 * Never stores passwords — only attempt count and lockout timestamp in memory.
 */
export class LoginRateLimiter {
  private failedAttempts = 0;
  private lockedUntilMs = 0;

  check(nowMs = Date.now()): { allowed: boolean; retryAfterSec: number } {
    if (nowMs < this.lockedUntilMs) {
      return {
        allowed: false,
        retryAfterSec: Math.ceil((this.lockedUntilMs - nowMs) / 1000),
      };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  recordFailure(nowMs = Date.now()): { locked: boolean; retryAfterSec: number } {
    this.failedAttempts += 1;
    if (this.failedAttempts >= 5) {
      const penaltySec = Math.min(60, 15 * (this.failedAttempts - 4));
      this.lockedUntilMs = nowMs + penaltySec * 1000;
      return { locked: true, retryAfterSec: penaltySec };
    }
    return { locked: false, retryAfterSec: 0 };
  }

  recordSuccess(): void {
    this.failedAttempts = 0;
    this.lockedUntilMs = 0;
  }
}

const loginLimiter = new LoginRateLimiter();

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada e spam.';
  }
  if (lower.includes('already registered') || lower.includes('already exists')) {
    return 'Este endereço de e-mail já está cadastrado.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  if (lower.includes('weak password') || lower.includes('password should be')) {
    return 'A senha não atende aos requisitos mínimos de segurança.';
  }
  return message || 'Não foi possível concluir a autenticação.';
}

export async function getCurrentSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session ?? null;
}

export function subscribeAuthChanges(cb: (session: Session | null) => void): () => void {
  const client = getSupabaseClient();
  if (!client) return () => undefined;
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    cb(session ?? null);
  });
  return () => data.subscription.unsubscribe();
}

export async function signInWithEmail(email: string, password: string): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      message: 'Supabase Auth não configurado neste ambiente. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.',
    };
  }

  const gate = loginLimiter.check();
  if (!gate.allowed) {
    return {
      ok: false,
      retryAfterSec: gate.retryAfterSec,
      message: `Muitas tentativas de login. Aguarde ${gate.retryAfterSec}s para tentar novamente.`,
    };
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return { ok: false, message: 'Informe um endereço de e-mail válido.' };
  }
  if (!password) {
    return { ok: false, message: 'Digite sua senha.' };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error) {
    const lock = loginLimiter.recordFailure();
    return {
      ok: false,
      retryAfterSec: lock.retryAfterSec || undefined,
      message: lock.locked
        ? `Muitas tentativas incorretas. Aguarde ${lock.retryAfterSec}s.`
        : translateAuthError(error.message),
    };
  }

  loginLimiter.recordSuccess();
  if (!data.user?.email_confirmed_at) {
    return {
      ok: false,
      needsEmailConfirmation: true,
      message: 'Confirme seu endereço de e-mail antes de acessar o modo online.',
    };
  }

  return {
    ok: true,
    message: 'Login realizado com sucesso!',
    user: data.user,
    session: data.session,
  };
}

export async function signUpWithEmail(params: SignUpParams): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      message: 'Supabase Auth não configurado neste ambiente. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.',
    };
  }

  const nameCheck = isValidPilotName(params.pilotName);
  if (!nameCheck.ok) {
    return { ok: false, message: nameCheck.error ?? 'Nome de piloto inválido.' };
  }

  const cleanEmail = params.email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return { ok: false, message: 'Informe um endereço de e-mail válido (ex: seuemail@gmail.com).' };
  }

  const passCheck = validatePasswordStrength(params.password);
  if (!passCheck.ok) {
    return { ok: false, message: passCheck.error ?? 'Senha inválida.' };
  }

  if (params.password !== params.confirmPassword) {
    return { ok: false, message: 'As senhas digitadas não coincidem.' };
  }

  if (!params.acceptedTerms) {
    return { ok: false, message: 'Aceite os termos de uso para criar sua conta.' };
  }

  // Prevent duplicate pilot names before submitting sign up
  const { data: available, error: availErr } = await client.rpc('check_pilot_name_available', {
    p_pilot_name: nameCheck.clean,
  });
  if (!availErr && available === false) {
    return { ok: false, message: 'Este nome de piloto já está em uso. Escolha outro.' };
  }

  const emailRedirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;

  const { data, error } = await client.auth.signUp({
    email: cleanEmail,
    password: params.password,
    options: {
      emailRedirectTo,
      data: {
        pilot_name: nameCheck.clean,
        accepted_terms: 'true',
      },
    },
  });

  if (error) {
    return { ok: false, message: translateAuthError(error.message) };
  }

  const needsConfirm = !data.session || !data.user?.email_confirmed_at;
  return {
    ok: true,
    needsEmailConfirmation: needsConfirm,
    user: data.user,
    session: data.session,
    message: needsConfirm
      ? 'Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme antes de entrar.'
      : 'Conta criada e autenticada com sucesso!',
  };
}

export async function sendPasswordResetEmail(email: string): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      message: 'Supabase Auth não configurado neste ambiente.',
    };
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return { ok: false, message: 'Informe um endereço de e-mail válido.' };
  }
  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await client.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
  if (error) {
    return { ok: false, message: translateAuthError(error.message) };
  }
  return {
    ok: true,
    message: 'Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.',
  };
}

export async function signOutAccount(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function getFreshAccessToken(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}
