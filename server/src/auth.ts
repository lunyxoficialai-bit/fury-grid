import { getSupabaseAdmin, loadVerifiedPilot } from './db.js';
import type { VerifiedPilotRecord } from './db.js';

/**
 * Authenticates a Colyseus WebSocket join request by verifying the real
 * Supabase JWT signature, validity, identity, and email confirmation status.
 * Never accepts anonymous connections or client-claimed user IDs/names!
 */
export async function authenticateSocketJoin(options: unknown): Promise<VerifiedPilotRecord> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new Error('Servidor online sem SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY configuradas.');
  }

  const rawToken =
    options && typeof options === 'object' && typeof (options as Record<string, unknown>).accessToken === 'string'
      ? (options as Record<string, string>).accessToken.trim()
      : '';

  if (!rawToken || rawToken.length < 20) {
    throw new Error('Token de autenticação ausente.');
  }

  const { data, error } = await admin.auth.getUser(rawToken);
  if (error || !data.user) {
    throw new Error('Sessão inválida ou expirada. Faça login novamente.');
  }

  if (!data.user.email_confirmed_at) {
    throw new Error('Confirme seu endereço de e-mail antes de entrar em partidas online.');
  }

  const pilot = await loadVerifiedPilot(data.user.id);
  if (!pilot) {
    throw new Error('Perfil de piloto não encontrado para esta conta.');
  }

  return pilot;
}
