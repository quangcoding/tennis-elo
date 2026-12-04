-- Local development seed data (mirrors DEFAULT_PLAYERS in src/domain/constants.ts)
-- Automatically executed by `supabase start` (first boot) and `supabase db reset`.

insert into public.players (
  _id,
  name,
  current_score,
  initial_score,
  created_at,
  matches_played,
  wins,
  losses,
  history
)
values
  ('p01', 'Quang', 6.0, 6.0, '2026-07-01T00:00:00.000Z', 0, 0, 0, '[6.0]'::jsonb),
  ('p02', 'Tuyển', 6.0, 6.0, '2026-07-01T00:00:00.000Z', 0, 0, 0, '[6.0]'::jsonb),
  ('p03', 'Khánh', 6.0, 6.0, '2026-07-01T00:00:00.000Z', 0, 0, 0, '[6.0]'::jsonb),
  ('p04', 'Hoàng', 6.0, 6.0, '2026-07-01T00:00:00.000Z', 0, 0, 0, '[6.0]'::jsonb),
  ('p05', 'Hiếu',  6.0, 6.0, '2026-07-01T00:00:00.000Z', 0, 0, 0, '[6.0]'::jsonb),
  ('p06', 'Giang', 6.0, 6.0, '2026-07-01T00:00:00.000Z', 0, 0, 0, '[6.0]'::jsonb),
  ('p07', 'Tùng',  6.0, 6.0, '2026-07-01T00:00:00.000Z', 0, 0, 0, '[6.0]'::jsonb),
  ('p08', 'Long',  6.0, 6.0, '2026-07-01T00:00:00.000Z', 0, 0, 0, '[6.0]'::jsonb)
on conflict (_id) do nothing;
