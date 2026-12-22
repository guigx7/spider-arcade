-- Contas do SpiderArcade. O banco é compartilhado com outros projetos: tudo aqui começa com spdr_
-- e nada fora disso é tocado. O login é do próprio jogo, sem o Auth do Supabase.

create table if not exists public.spdr_users (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and length(email) <= 254),
  name text not null check (length(name) between 1 and 24),
  -- Nulo para quem só entra com o Google.
  password_hash text,
  password_at timestamptz,
  google_sub text,
  avatar text not null default 'ametista',
  title text,
  created_at timestamptz not null default now()
);
create unique index if not exists spdr_users_email_idx on public.spdr_users (email);
create unique index if not exists spdr_users_google_idx on public.spdr_users (google_sub) where google_sub is not null;

-- Um aparelho conectado. Só o resumo do token fica aqui; o token mora no cookie.
create table if not exists public.spdr_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.spdr_users (id) on delete cascade,
  token_hash text not null,
  device_id text not null,
  device_name text not null,
  device_kind text not null check (device_kind in ('pc', 'cel')),
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create unique index if not exists spdr_sessions_token_idx on public.spdr_sessions (token_hash);
create index if not exists spdr_sessions_user_idx on public.spdr_sessions (user_id, seen_at desc);

-- Códigos e links de uso único. O segredo fica com quem pediu; aqui, só o resumo.
create table if not exists public.spdr_tickets (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (purpose in ('signup', 'email', 'delete', 'reset')),
  user_id uuid references public.spdr_users (id) on delete cascade,
  email text not null,
  ticket_hash text not null,
  code_hash text,
  payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  sent_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create unique index if not exists spdr_tickets_hash_idx on public.spdr_tickets (ticket_hash);
create index if not exists spdr_tickets_user_idx on public.spdr_tickets (user_id);
create index if not exists spdr_tickets_expires_idx on public.spdr_tickets (expires_at);

-- Freio contra tentativas em massa.
create table if not exists public.spdr_limits (
  key text primary key,
  hits integer not null,
  reset_at timestamptz not null
);

-- Nível, conquistas e estatísticas já somadas. A conta é feita no servidor, partida por partida.
create table if not exists public.spdr_progress (
  user_id uuid primary key references public.spdr_users (id) on delete cascade,
  xp integer not null default 0 check (xp >= 0),
  ledger jsonb not null,
  imports text[] not null default '{}',
  rev integer not null default 0,
  updated_at timestamptz not null default now()
);

-- Cada partida terminada, com as jogadas, uma vez só.
create table if not exists public.spdr_matches (
  user_id uuid not null references public.spdr_users (id) on delete cascade,
  id text not null check (length(id) between 1 and 64),
  kind text not null check (kind in ('classic', 'daily', 'arcade')),
  won boolean not null,
  score integer not null,
  time_ms integer not null,
  xp integer not null,
  detail jsonb not null,
  played_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists spdr_matches_recent_idx on public.spdr_matches (user_id, played_at desc);

create table if not exists public.spdr_achievements (
  user_id uuid not null references public.spdr_users (id) on delete cascade,
  id text not null,
  won_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- A partida aberta de cada modo, para continuar em outro aparelho. payload nulo: não há partida aberta.
create table if not exists public.spdr_saves (
  user_id uuid not null references public.spdr_users (id) on delete cascade,
  kind text not null check (kind in ('classic', 'daily', 'arcade')),
  rev integer not null default 1,
  game_id text not null,
  payload jsonb,
  device_id text not null,
  device_name text not null,
  device_kind text not null,
  saved_at timestamptz not null,
  primary key (user_id, kind)
);

-- Só o servidor do jogo fala com estas tabelas. RLS ligada sem nenhuma política fecha a porta
-- da API pública do Supabase; o revoke tira também a permissão das chaves públicas.
do $$
declare t text;
begin
  foreach t in array array['spdr_users','spdr_sessions','spdr_tickets','spdr_limits','spdr_progress','spdr_matches','spdr_achievements','spdr_saves'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on public.%I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on public.%I from authenticated', t); end if;
  end loop;
end $$;
