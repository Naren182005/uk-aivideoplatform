-- Engagement: My List, watch progress (continue watching / resume), likes.
-- Same model as 0001: clients READ their own rows through RLS; all WRITES go
-- through server actions with the service role after an auth check.

create table public.saved_series (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  series_id  uuid not null references public.series (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, series_id)
);
create index on public.saved_series (user_id, created_at desc);

create table public.watch_progress (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  episode_id uuid not null references public.episodes (id) on delete cascade,
  series_id  uuid not null references public.series (id) on delete cascade,
  position_s int not null default 0 check (position_s >= 0),
  duration_s int check (duration_s is null or duration_s > 0),
  completed  boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);
create index on public.watch_progress (user_id, updated_at desc);
create index on public.watch_progress (series_id, updated_at desc);

create table public.episode_likes (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  episode_id uuid not null references public.episodes (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);
create index on public.episode_likes (episode_id);

revoke insert, update, delete on public.saved_series, public.watch_progress, public.episode_likes from anon, authenticated;

alter table public.saved_series   enable row level security;
alter table public.watch_progress enable row level security;
alter table public.episode_likes  enable row level security;

create policy "own saved series" on public.saved_series for select using (user_id = auth.uid());
create policy "own progress"     on public.watch_progress for select using (user_id = auth.uid());
create policy "own likes"        on public.episode_likes for select using (user_id = auth.uid());
