import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface OnlineConfigStatus {
  supabaseConfigured: boolean;
  multiplayerConfigured: boolean;
  supabaseUrl: string | null;
  multiplayerUrl: string | null;
  missingVars: string[];
}

function readEnv(key: string): string {
  try {
    const val = (import.meta.env as Record<string, string | undefined>)[key];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

function isPlaceholder(value: string): boolean {
  if (!value) return true;
  return /SEU-PROJETO|SUA_CHAVE|exemplo\.com|MY_/i.test(value);
}

export function getOnlineConfigStatus(): OnlineConfigStatus {
  const supabaseUrl = readEnv('VITE_SUPABASE_URL');
  const supabaseAnonKey = readEnv('VITE_SUPABASE_ANON_KEY');
  const multiplayerUrl = readEnv('VITE_MULTIPLAYER_URL');

  const supabaseOk = !isPlaceholder(supabaseUrl) && !isPlaceholder(supabaseAnonKey) && /^https?:\/\//i.test(supabaseUrl);
  const mpOk = !isPlaceholder(multiplayerUrl) && /^wss?:\/\//i.test(multiplayerUrl);

  const missingVars: string[] = [];
  if (!supabaseUrl || isPlaceholder(supabaseUrl)) missingVars.push('VITE_SUPABASE_URL');
  if (!supabaseAnonKey || isPlaceholder(supabaseAnonKey)) missingVars.push('VITE_SUPABASE_ANON_KEY');
  if (!mpOk) missingVars.push('VITE_MULTIPLAYER_URL');

  return {
    supabaseConfigured: supabaseOk,
    multiplayerConfigured: mpOk,
    supabaseUrl: supabaseOk ? supabaseUrl : null,
    multiplayerUrl: mpOk ? multiplayerUrl : null,
    missingVars,
  };
}

let cachedClient: SupabaseClient | null = null;

/**
 * Returns the real Supabase Auth & PostgreSQL client when properly configured,
 * or null when environment variables are missing (never mocks auth!).
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient) return cachedClient;
  const status = getOnlineConfigStatus();
  if (!status.supabaseConfigured) return null;

  const url = readEnv('VITE_SUPABASE_URL');
  const anonKey = readEnv('VITE_SUPABASE_ANON_KEY');

  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}

/** Converts ws(s)://server to http(s)://server for health/status REST calls */
export function getMultiplayerHttpUrl(): string | null {
  const status = getOnlineConfigStatus();
  if (!status.multiplayerUrl) return null;
  return status.multiplayerUrl
    .replace(/^wss:\/\//i, 'https://')
    .replace(/^ws:\/\//i, 'http://')
    .replace(/\/+$/, '');
}
