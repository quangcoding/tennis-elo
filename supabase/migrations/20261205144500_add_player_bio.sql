-- Add nullable bio fields (strengths, play_style) to public.players
alter table public.players
  add column if not exists strengths text,
  add column if not exists play_style text;
