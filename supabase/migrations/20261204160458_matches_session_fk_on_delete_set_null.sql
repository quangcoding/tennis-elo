-- Allow deleting a session without failing on matches.session_id foreign key:
-- detaches linked matches by setting session_id = NULL on session deletion.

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
