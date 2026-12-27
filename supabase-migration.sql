-- Run this once in the Supabase SQL Editor before switching the app to Supabase.
-- Safe to re-run (uses IF NOT EXISTS everywhere).

-- 1. Seasons table (new)
create table if not exists seasons (
  _id text primary key,
  name text not null,
  start_date date not null,
  end_date date not null,
  description text,
  created_at timestamptz not null default now()
);

-- 2. Sessions: link to a season
alter table sessions add column if not exists season_id text references seasons(_id);

-- 3. Matches table (create if it doesn't exist yet)
create table if not exists matches (
  id text primary key,
  winner_ids jsonb not null,
  winner_names jsonb not null,
  loser_ids jsonb not null,
  loser_names jsonb not null,
  score text not null,
  elo_change numeric not null,
  played_at timestamptz not null,
  winner_id text,
  winner_name text,
  loser_id text,
  loser_name text
);

-- 4. Matches: link to a session (N matches -> 1 session, detach on session delete)
alter table matches add column if not exists session_id text references sessions(_id) on delete set null;

do $$
declare
  fk_name text;
begin
  for fk_name in
    select c.conname
    from pg_constraint c
    join pg_attribute a
      on a.attrelid = c.conrelid
     and a.attnum = any(c.conkey)
    where c.conrelid = 'public.matches'::regclass
      and c.contype = 'f'
      and a.attname = 'session_id'
  loop
    execute format('alter table public.matches drop constraint %I', fk_name);
  end loop;

  alter table public.matches
    add constraint matches_session_id_fkey
    foreign key (session_id)
    references public.sessions(_id)
    on delete set null;
end $$;

-- 5. Players: optional base64 avatar (strictly <= 1 MiB) and bio fields (strengths, play_style)
alter table public.players add column if not exists avatar_url text;
alter table public.players add column if not exists strengths text;
alter table public.players add column if not exists play_style text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.players'::regclass
      and conname = 'players_avatar_url_max_size_check'
  ) then
    alter table public.players
      add constraint players_avatar_url_max_size_check
      check (avatar_url is null or octet_length(avatar_url) <= 1048576);
  end if;
end $$;

-- 6. Tournaments table (past tournament history managed in Admin; all fields except _id are nullable)
create table if not exists public.tournaments (
  _id text primary key,
  name text,
  held_date date,
  location text,
  type text check (type is null or type in ('singles', 'doubles')),
  first_place_ids jsonb default '[]'::jsonb,
  first_place_names jsonb default '[]'::jsonb,
  second_place_ids jsonb default '[]'::jsonb,
  second_place_names jsonb default '[]'::jsonb,
  third_place_ids jsonb default '[]'::jsonb,
  third_place_names jsonb default '[]'::jsonb,
  mvp_id text references public.players(_id) on delete set null,
  mvp_name text,
  created_at timestamptz default now()
);

alter table public.tournaments
  alter column name drop not null,
  alter column held_date drop not null,
  alter column location drop not null,
  alter column type drop not null,
  alter column first_place_ids drop not null,
  alter column first_place_names drop not null,
  alter column second_place_ids drop not null,
  alter column second_place_names drop not null,
  alter column third_place_ids drop not null,
  alter column third_place_names drop not null,
  alter column created_at drop not null;

create index if not exists tournaments_held_date_idx on public.tournaments (held_date desc);
create index if not exists tournaments_mvp_id_idx on public.tournaments (mvp_id);
grant select, insert, update, delete on table public.tournaments to anon, authenticated;
alter table public.tournaments enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'tournaments'
      and policyname = 'allow all tournaments'
  ) then
    create policy "allow all tournaments"
      on public.tournaments
      for all
      to anon, authenticated
      using (true)
      with check (true);
  end if;
end $$;

-- 7. Elo reset dates table (managed in Admin)
create table if not exists public.elo_resets (
  _id text primary key,
  reset_date date not null unique,
  reset_score numeric not null default 6.0,
  note text not null default '',
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on table public.elo_resets to anon, authenticated;
alter table public.elo_resets enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'elo_resets'
      and policyname = 'allow all elo_resets'
  ) then
    create policy "allow all elo_resets"
      on public.elo_resets
      for all
      to anon, authenticated
      using (true)
      with check (true);
  end if;
end $$;

-- 8. RLS: mirror whatever policy already exists on "players"/"sessions" onto
--    "seasons" and "matches" (enable RLS + allow the anon role to
--    select/insert/update/delete), e.g.:
-- alter table seasons enable row level security;
-- create policy "allow all seasons" on seasons for all using (true) with check (true);
-- alter table matches enable row level security;
-- create policy "allow all matches" on matches for all using (true) with check (true);
