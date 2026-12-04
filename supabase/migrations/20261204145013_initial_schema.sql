-- Initial schema for tennis-elo (mirrors production Supabase tables & RLS)
-- Tables: players, seasons, sessions, matches

-- 1. Players
create table if not exists public.players (
  _id text primary key,
  name text not null,
  current_score numeric not null default 6.0,
  initial_score numeric not null default 6.0,
  created_at timestamptz not null default now(),
  matches_played integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  history jsonb not null default '[6.0]'::jsonb
);

-- 2. Seasons
create table if not exists public.seasons (
  _id text primary key,
  name text not null,
  start_date date not null,
  end_date date not null,
  description text,
  created_at timestamptz not null default now()
);

-- 3. Sessions (linked to an optional season)
create table if not exists public.sessions (
  _id text primary key,
  date timestamptz not null,
  quarter text not null,
  note text not null default '',
  changes jsonb not null default '[]'::jsonb,
  season_id text references public.seasons(_id)
);

-- 4. Matches (N matches -> 1 optional session)
create table if not exists public.matches (
  id text primary key,
  winner_ids jsonb not null,
  winner_names jsonb not null,
  loser_ids jsonb not null,
  loser_names jsonb not null,
  score text not null,
  elo_change numeric not null,
  played_at timestamptz not null,
  session_id text references public.sessions(_id),
  winner_id text,
  winner_name text,
  loser_id text,
  loser_name text
);

-- Indexes on foreign keys and common ordering columns
create index if not exists sessions_season_id_idx on public.sessions (season_id);
create index if not exists sessions_date_idx on public.sessions (date desc);
create index if not exists matches_session_id_idx on public.matches (session_id);
create index if not exists matches_played_at_idx on public.matches (played_at desc);

-- Explicit Data API role grants (safe regardless of auto_expose_new_tables)
grant select, insert, update, delete on table public.players to anon, authenticated;
grant select, insert, update, delete on table public.seasons to anon, authenticated;
grant select, insert, update, delete on table public.sessions to anon, authenticated;
grant select, insert, update, delete on table public.matches to anon, authenticated;

-- Row Level Security (RLS)
-- NOTE: The app currently runs without user authentication (anon role).
-- Tighten these policies if Supabase Auth is added in the future.
alter table public.players enable row level security;
alter table public.seasons enable row level security;
alter table public.sessions enable row level security;
alter table public.matches enable row level security;

create policy "allow all players"
  on public.players
  for all
  to anon, authenticated
  using (true)
  with check (true);

create policy "allow all seasons"
  on public.seasons
  for all
  to anon, authenticated
  using (true)
  with check (true);

create policy "allow all sessions"
  on public.sessions
  for all
  to anon, authenticated
  using (true)
  with check (true);

create policy "allow all matches"
  on public.matches
  for all
  to anon, authenticated
  using (true)
  with check (true);
