-- Past tournaments history table (managed in Admin)
create table if not exists public.tournaments (
  _id text primary key,
  name text not null,
  held_date date not null,
  location text not null default '',
  type text not null check (type in ('singles', 'doubles')),
  first_place_ids jsonb not null default '[]'::jsonb,
  first_place_names jsonb not null default '[]'::jsonb,
  second_place_ids jsonb not null default '[]'::jsonb,
  second_place_names jsonb not null default '[]'::jsonb,
  third_place_ids jsonb not null default '[]'::jsonb,
  third_place_names jsonb not null default '[]'::jsonb,
  mvp_id text references public.players(_id) on delete set null,
  mvp_name text,
  created_at timestamptz not null default now()
);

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
