-- The database for Parlay Cards rooms (Supabase project parlay-cards-online). Phones can't read it: only the server function can.
create table public.rooms (
  code text primary key check (code ~ '^[A-Z]{4}$'),
  version integer not null default 1,
  state jsonb not null,
  made_at timestamptz not null default now(),
  used_at timestamptz not null default now()
);
create index rooms_made_at on public.rooms (made_at);
create index rooms_used_at on public.rooms (used_at);

-- When each phone last checked in, kept apart from the room so that checking in never gets in the way of a card being played.
create table public.seen (
  code text not null references public.rooms (code) on delete cascade,
  player text not null,
  at timestamptz not null default now(),
  primary key (code, player)
);

alter table public.rooms enable row level security;
alter table public.seen enable row level security;
revoke all on public.rooms, public.seen from anon, authenticated;
grant select, insert, update, delete on public.rooms, public.seen to service_role;
