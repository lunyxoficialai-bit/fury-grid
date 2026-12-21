-- =============================================================================
-- FURY GRID — Supabase PostgreSQL Schema, RLS & Authoritative Server RPCs
-- =============================================================================
-- Execute este script no SQL Editor do seu projeto Supabase.
-- Todas as transações financeiras, compras e resultados de corrida são
-- validados no servidor/banco com Row Level Security (RLS) rigoroso.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Catálogo oficial de veículos (fonte de verdade de preços no banco)
CREATE TABLE IF NOT EXISTS public.vehicle_catalog (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price BIGINT NOT NULL CHECK (price >= 0),
  is_free BOOLEAN NOT NULL DEFAULT false,
  eligible_online BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO public.vehicle_catalog (id, name, price, is_free, eligible_online) VALUES
  ('skyline-r34',    'Nissan Skyline GT-R R34',         0,       true,  true),
  ('supra-mk4',      'Toyota Supra MK4',                180000,  false, true),
  ('evo-ix',         'Mitsubishi Lancer Evolution IX',  220000,  false, true),
  ('gtr-r35',        'Nissan GT-R R35',                 350000,  false, true),
  ('porsche-gt3rs',  'Porsche 911 GT3 RS',              650000,  false, true),
  ('huracan',        'Lamborghini Huracán',             900000,  false, true),
  ('mclaren-720s',   'McLaren 720S',                    1100000, false, true),
  ('bugatti-chiron', 'Bugatti Chiron',                  2000000, false, true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  price = EXCLUDED.price,
  is_free = EXCLUDED.is_free,
  eligible_online = EXCLUDED.eligible_online;

-- 2. Perfis permanentes (e-mail permanece privado em auth.users!)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  pilot_name TEXT NOT NULL CHECK (char_length(trim(pilot_name)) BETWEEN 3 AND 24),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  active_car_id TEXT NOT NULL DEFAULT 'skyline-r34' REFERENCES public.vehicle_catalog(id),
  terms_accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_pilot_name_lower_idx
  ON public.profiles (LOWER(trim(pilot_name)));

-- 3. Carteira de Fichas de Corrida (F)
CREATE TABLE IF NOT EXISTS public.wallets (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Veículos adquiridos por conta
CREATE TABLE IF NOT EXISTS public.owned_vehicles (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vehicle_id TEXT NOT NULL REFERENCES public.vehicle_catalog(id),
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, vehicle_id)
);

-- 5. Estatísticas acumuladas
CREATE TABLE IF NOT EXISTS public.player_stats (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  races_played INTEGER NOT NULL DEFAULT 0 CHECK (races_played >= 0),
  best_position INTEGER CHECK (best_position IS NULL OR (best_position >= 1 AND best_position <= 8)),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Corridas online registradas pelo servidor Colyseus
CREATE TABLE IF NOT EXISTS public.races (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id TEXT UNIQUE NOT NULL,
  track_name TEXT NOT NULL DEFAULT 'CIRCUITO DE TESTES 01',
  total_laps INTEGER NOT NULL CHECK (total_laps >= 1 AND total_laps <= 10),
  participant_count INTEGER NOT NULL CHECK (participant_count >= 1 AND participant_count <= 8),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Resultados oficiais (sem e-mail!)
CREATE TABLE IF NOT EXISTS public.race_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  race_id UUID NOT NULL REFERENCES public.races(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pilot_name TEXT NOT NULL,
  vehicle_id TEXT NOT NULL REFERENCES public.vehicle_catalog(id),
  position INTEGER NOT NULL CHECK (position >= 1 AND position <= 8),
  total_time_ms INTEGER NOT NULL CHECK (total_time_ms >= 0),
  best_lap_ms INTEGER CHECK (best_lap_ms IS NULL OR best_lap_ms >= 0),
  laps_completed INTEGER NOT NULL CHECK (laps_completed >= 0),
  reward_fichas BIGINT NOT NULL DEFAULT 0 CHECK (reward_fichas >= 0),
  xp_earned INTEGER NOT NULL DEFAULT 0 CHECK (xp_earned >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (race_id, user_id)
);

-- 8. Livro-razão de recompensas/compras (garante idempotência!)
CREATE TABLE IF NOT EXISTS public.reward_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Provisionamento automático ao confirmar/criar conta no Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw_name TEXT;
  v_candidate TEXT;
  v_terms TIMESTAMPTZ;
BEGIN
  v_raw_name := COALESCE(trim(NEW.raw_user_meta_data->>'pilot_name'), '');
  IF char_length(v_raw_name) < 3 THEN
    v_raw_name := 'Piloto_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  END IF;
  v_raw_name := left(regexp_replace(v_raw_name, '[^a-zA-Z0-9_À-ÿ -]', '', 'g'), 24);
  IF char_length(trim(v_raw_name)) < 3 THEN
    v_raw_name := 'Piloto_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  END IF;

  -- Garante unicidade mesmo em cadastro simultâneo
  IF EXISTS (SELECT 1 FROM public.profiles WHERE LOWER(trim(pilot_name)) = LOWER(trim(v_raw_name))) THEN
    v_candidate := left(trim(v_raw_name), 17) || '_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  ELSE
    v_candidate := trim(v_raw_name);
  END IF;

  v_terms := CASE
    WHEN COALESCE(NEW.raw_user_meta_data->>'accepted_terms', 'false') = 'true' THEN now()
    ELSE NULL
  END;

  INSERT INTO public.profiles (id, pilot_name, level, xp, active_car_id, terms_accepted_at)
  VALUES (NEW.id, v_candidate, 1, 0, 'skyline-r34', v_terms)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.wallets (user_id, balance)
  VALUES (NEW.id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.owned_vehicles (user_id, vehicle_id)
  VALUES (NEW.id, 'skyline-r34')
  ON CONFLICT (user_id, vehicle_id) DO NOTHING;

  INSERT INTO public.player_stats (user_id, wins, races_played, best_position)
  VALUES (NEW.id, 0, 0, NULL)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 10. Row Level Security (RLS) em TODAS as tabelas
ALTER TABLE public.vehicle_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.owned_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.races ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.race_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_ledger ENABLE ROW LEVEL SECURITY;

-- Catálogo: leitura pública
DROP POLICY IF EXISTS "vehicle_catalog_select_all" ON public.vehicle_catalog;
CREATE POLICY "vehicle_catalog_select_all"
  ON public.vehicle_catalog FOR SELECT
  TO anon, authenticated
  USING (true);

-- Perfis: usuário lê somente o próprio perfil privado
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- Carteira: somente leitura própria (modificações apenas via RPC validada)
DROP POLICY IF EXISTS "wallets_select_own" ON public.wallets;
CREATE POLICY "wallets_select_own"
  ON public.wallets FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Veículos adquiridos: somente leitura própria
DROP POLICY IF EXISTS "owned_vehicles_select_own" ON public.owned_vehicles;
CREATE POLICY "owned_vehicles_select_own"
  ON public.owned_vehicles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Estatísticas: somente leitura própria
DROP POLICY IF EXISTS "player_stats_select_own" ON public.player_stats;
CREATE POLICY "player_stats_select_own"
  ON public.player_stats FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Histórico de corridas e resultados: usuário lê suas próprias corridas
DROP POLICY IF EXISTS "race_results_select_own" ON public.race_results;
CREATE POLICY "race_results_select_own"
  ON public.race_results FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "races_select_participated" ON public.races;
CREATE POLICY "races_select_participated"
  ON public.races FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.race_results rr
      WHERE rr.race_id = races.id AND rr.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "reward_ledger_select_own" ON public.reward_ledger;
CREATE POLICY "reward_ledger_select_own"
  ON public.reward_ledger FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Revoga qualquer escrita direta do cliente nas tabelas protegidas
REVOKE INSERT, UPDATE, DELETE ON public.vehicle_catalog, public.profiles, public.wallets,
  public.owned_vehicles, public.player_stats, public.races, public.race_results,
  public.reward_ledger FROM anon, authenticated;

-- 11. RPCs seguras para ações do próprio jogador autenticado

CREATE OR REPLACE FUNCTION public.update_pilot_name(p_pilot_name TEXT)
RETURNS TABLE (pilot_name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_clean TEXT := trim(p_pilot_name);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;
  IF char_length(v_clean) < 3 OR char_length(v_clean) > 24 THEN
    RAISE EXCEPTION 'Nome de piloto deve ter entre 3 e 24 caracteres.';
  END IF;
  IF v_clean !~ '^[a-zA-Z0-9_À-ÿ -]+$' THEN
    RAISE EXCEPTION 'Nome de piloto contém caracteres não permitidos.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE LOWER(trim(profiles.pilot_name)) = LOWER(v_clean) AND id <> v_uid
  ) THEN
    RAISE EXCEPTION 'Este nome de piloto já está em uso.';
  END IF;

  UPDATE public.profiles
  SET pilot_name = v_clean, updated_at = now()
  WHERE id = v_uid;

  RETURN QUERY SELECT v_clean;
END;
$$;

CREATE OR REPLACE FUNCTION public.check_pilot_name_available(p_pilot_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE LOWER(trim(pilot_name)) = LOWER(trim(p_pilot_name))
  );
$$;

CREATE OR REPLACE FUNCTION public.purchase_vehicle(p_vehicle_id TEXT)
RETURNS TABLE (new_balance BIGINT, vehicle_id TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_price BIGINT;
  v_balance BIGINT;
  v_ledger_key TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  SELECT price INTO v_price FROM public.vehicle_catalog WHERE id = p_vehicle_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Veículo não encontrado no catálogo.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.owned_vehicles ov WHERE ov.user_id = v_uid AND ov.vehicle_id = p_vehicle_id) THEN
    SELECT balance INTO v_balance FROM public.wallets WHERE user_id = v_uid;
    RETURN QUERY SELECT COALESCE(v_balance, 0), p_vehicle_id;
    RETURN;
  END IF;

  -- Trava pessimista para impedir gasto duplo simultâneo
  SELECT balance INTO v_balance FROM public.wallets WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Carteira não encontrada.';
  END IF;
  IF v_balance < v_price THEN
    RAISE EXCEPTION 'Saldo insuficiente de Fichas de Corrida.';
  END IF;

  UPDATE public.wallets
  SET balance = balance - v_price, updated_at = now()
  WHERE user_id = v_uid
  RETURNING balance INTO v_balance;

  INSERT INTO public.owned_vehicles (user_id, vehicle_id)
  VALUES (v_uid, p_vehicle_id);

  v_ledger_key := 'purchase:' || v_uid::text || ':' || p_vehicle_id;
  INSERT INTO public.reward_ledger (idempotency_key, user_id, amount, reason)
  VALUES (v_ledger_key, v_uid, -v_price, 'Compra de veículo: ' || p_vehicle_id)
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN QUERY SELECT v_balance, p_vehicle_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.select_active_vehicle(p_vehicle_id TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.owned_vehicles
    WHERE user_id = v_uid AND vehicle_id = p_vehicle_id
  ) THEN
    RAISE EXCEPTION 'Você não possui este veículo.';
  END IF;

  UPDATE public.profiles
  SET active_car_id = p_vehicle_id, updated_at = now()
  WHERE id = v_uid;

  RETURN p_vehicle_id;
END;
$$;

-- 12. RPC EXCLUSIVA DO SERVIDOR MULTIPLAYER (service_role)
-- O navegador NUNCA pode chamar esta função diretamente!
CREATE OR REPLACE FUNCTION public.register_race_outcome(
  p_run_id TEXT,
  p_track_name TEXT,
  p_total_laps INTEGER,
  p_started_at TIMESTAMPTZ,
  p_finished_at TIMESTAMPTZ,
  p_results JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_race_id UUID;
  v_item JSONB;
  v_user_id UUID;
  v_pos INTEGER;
  v_reward BIGINT;
  v_xp INTEGER;
  v_new_xp INTEGER;
  v_new_level INTEGER;
  v_ledger_key TEXT;
  v_count INTEGER := jsonb_array_length(p_results);
BEGIN
  IF v_count < 1 OR v_count > 8 THEN
    RAISE EXCEPTION 'Quantidade inválida de participantes.';
  END IF;

  -- Idempotência: se run_id já foi processado, retorna race_id sem pagar duas vezes
  SELECT id INTO v_race_id FROM public.races WHERE run_id = p_run_id;
  IF FOUND THEN
    RETURN v_race_id;
  END IF;

  INSERT INTO public.races (run_id, track_name, total_laps, participant_count, started_at, finished_at)
  VALUES (p_run_id, p_track_name, p_total_laps, v_count, p_started_at, p_finished_at)
  RETURNING id INTO v_race_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_results)
  LOOP
    v_user_id := (v_item->>'user_id')::uuid;
    v_pos := (v_item->>'position')::integer;
    v_reward := GREATEST(0, LEAST(500000, COALESCE((v_item->>'reward_fichas')::bigint, 0)));
    v_xp := GREATEST(0, LEAST(2500, COALESCE((v_item->>'xp_earned')::integer, 0)));

    INSERT INTO public.race_results (
      race_id, user_id, pilot_name, vehicle_id, position,
      total_time_ms, best_lap_ms, laps_completed, reward_fichas, xp_earned
    ) VALUES (
      v_race_id,
      v_user_id,
      v_item->>'pilot_name',
      v_item->>'vehicle_id',
      v_pos,
      GREATEST(0, (v_item->>'total_time_ms')::integer),
      NULLIF((v_item->>'best_lap_ms')::integer, 0),
      GREATEST(0, (v_item->>'laps_completed')::integer),
      v_reward,
      v_xp
    )
    ON CONFLICT (race_id, user_id) DO NOTHING;

    v_ledger_key := 'race:' || p_run_id || ':' || v_user_id::text;
    IF NOT EXISTS (SELECT 1 FROM public.reward_ledger WHERE idempotency_key = v_ledger_key) THEN
      INSERT INTO public.reward_ledger (idempotency_key, user_id, amount, reason)
      VALUES (v_ledger_key, v_user_id, v_reward, 'Corrida Online #' || v_pos::text);

      UPDATE public.wallets
      SET balance = balance + v_reward, updated_at = now()
      WHERE user_id = v_user_id;

      SELECT xp + v_xp, level INTO v_new_xp, v_new_level
      FROM public.profiles WHERE id = v_user_id FOR UPDATE;
      WHILE v_new_xp >= (1000 + (v_new_level - 1) * 500) LOOP
        v_new_xp := v_new_xp - (1000 + (v_new_level - 1) * 500);
        v_new_level := v_new_level + 1;
      END LOOP;

      UPDATE public.profiles
      SET xp = v_new_xp, level = v_new_level, updated_at = now()
      WHERE id = v_user_id;

      UPDATE public.player_stats
      SET
        races_played = races_played + 1,
        wins = wins + CASE WHEN v_pos = 1 THEN 1 ELSE 0 END,
        best_position = CASE
          WHEN best_position IS NULL THEN v_pos
          ELSE LEAST(best_position, v_pos)
        END,
        updated_at = now()
      WHERE user_id = v_user_id;
    END IF;
  END LOOP;

  RETURN v_race_id;
END;
$$;

-- Permissões explícitas nas RPCs
REVOKE ALL ON FUNCTION public.purchase_vehicle(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_vehicle(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.select_active_vehicle(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.select_active_vehicle(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.update_pilot_name(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_pilot_name(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.check_pilot_name_available(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_pilot_name_available(TEXT) TO anon, authenticated;

-- Somente o servidor Colyseus com service_role pode registrar resultados!
REVOKE ALL ON FUNCTION public.register_race_outcome(TEXT, TEXT, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_race_outcome(TEXT, TEXT, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ, JSONB)
  TO service_role;
