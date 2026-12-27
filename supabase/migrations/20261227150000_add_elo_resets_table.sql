-- Elo reset dates table (managed in Admin)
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
