# FURY GRID — Guia de Deploy Online (Supabase + Colyseus + Vercel)

Este guia descreve exatamente o que configurar para colocar o multiplayer real do **FURY GRID** no ar pela internet. Nenhuma credencial, URL ou jogador é simulado no código.

---

## 1. Configurar o Supabase (Auth + PostgreSQL + RLS)

1. Crie um projeto no [Supabase](https://supabase.com/).
2. No **SQL Editor**, execute integralmente o arquivo:
   ```
   supabase/migrations/001_fury_grid_online.sql
   ```
   Isso cria todas as tabelas (`vehicle_catalog`, `profiles`, `wallets`, `owned_vehicles`, `player_stats`, `races`, `race_results`, `reward_ledger`), o trigger de criação automática de perfil, **Row Level Security (RLS)** e as funções server-side (`purchase_vehicle`, `select_active_vehicle`, `update_pilot_name`, `register_race_outcome`).
3. Em **Authentication → Providers → Email**:
   - Mantenha **Email** ativado.
   - Ative **Confirm email** (obrigatório antes de entrar em partidas online).
   - **Não** ative login com Google / OAuth (conforme arquitetura do FURY GRID).
4. Em **Authentication → URL Configuration**:
   - Defina `Site URL` para o domínio da Vercel (ex.: `https://seu-app.vercel.app`).
   - Adicione URLs de redirecionamento para confirmação de e-mail e recuperação de senha.
5. Em **Project Settings → API**, anote:
   - `Project URL` (`SUPABASE_URL` / `VITE_SUPABASE_URL`)
   - `anon public key` (`VITE_SUPABASE_ANON_KEY` — segura para frontend)
   - `service_role secret key` (`SUPABASE_SERVICE_ROLE_KEY` — **SOMENTE no servidor Colyseus! Nunca na Vercel/frontend!**)

---

## 2. Publicar o Servidor Multiplayer Colyseus (fora da Vercel)

O servidor Colyseus precisa de hospedagem com suporte a processos persistentes e WebSocket (ex.: **Railway**, **Render**, **Fly.io** ou VPS Docker).

### Usando Docker (recomendado)
```bash
docker build -f server/Dockerfile -t fury-grid-server .
```

### Variáveis de ambiente obrigatórias NO SERVIDOR multiplayer:
```env
SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_SERVICE_ROLE_KEY=SUA_CHAVE_PRIVADA_SERVICE_ROLE
ALLOWED_ORIGINS=http://localhost:3000,https://seu-app.vercel.app
PORT=2567
```

Endpoints expostos pelo servidor:
- `GET /health` — status de saúde e se o Supabase Admin está configurado.
- `GET /api/online/status` — contagem **real** de jogadores conectados e salas ativas.
- `WS /` — conexão Colyseus autenticada por token JWT do Supabase (`fury_race`).

---

## 3. Publicar o Frontend na Vercel

No painel do projeto na **Vercel → Settings → Environment Variables**, adicione **somente** estas 3 variáveis públicas:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA_ANON
VITE_MULTIPLAYER_URL=wss://seu-servidor-multiplayer.exemplo.com
```

> Nunca coloque `SUPABASE_SERVICE_ROLE_KEY` na Vercel nem com prefixo `VITE_`.

---

## 4. Roteiro de Testes Reais (2+ jogadores)

1. Acesse a URL publicada em dois navegadores ou computadores diferentes.
2. Cadastre duas contas com e-mails reais (ex.: Gmail) e senhas distintas do FURY GRID.
3. Confirme ambos os e-mails pelos links recebidos.
4. Faça login nas duas contas e teste **Esqueci minha senha** / **Sair** / **Entrar**.
5. Abra **ONLINE → PARTIDA RÁPIDA** nos dois computadores.
6. Confirme que os dois aparecem na mesma sala (`2 / 8`), com seus nomes de piloto e carros reais, e que a contagem regressiva inicia automaticamente.
7. Corra e confirme sincronização de movimento, ranking, colisão, desconexão/reconexão (janela de 20 s) e persistência do resultado e Fichas F no Supabase.
