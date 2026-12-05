-- Add nullable base64 avatar column to players (strictly <= 1 MiB)
alter table public.players
  add column if not exists avatar_url text;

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
