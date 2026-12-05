-- Make all tournament columns nullable (except primary key _id)
-- so optional fields and external/guest doubles partners (1 member in doubles) are supported.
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
