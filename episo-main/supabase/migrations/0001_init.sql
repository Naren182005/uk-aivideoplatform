-- Epiearn MVP schema
-- Model: READS go through Row-Level Security with the user's session.
--        WRITES go through Next.js server actions using the service role,
--        after explicit authorization checks. Clients have no write grants.

create extension if not exists pgcrypto;

-- ── Types ─────────────────────────────────────────────────────────────
create type public.user_role      as enum ('viewer', 'creator', 'admin');
create type public.creator_status as enum ('none', 'pending', 'active', 'suspended');
create type public.content_status as enum ('draft', 'pending', 'approved', 'rejected');
create type public.payment_status as enum ('initiated', 'success', 'failed', 'cancelled');

-- ── Tables ────────────────────────────────────────────────────────────
create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  email               text,
  display_name        text,
  role                public.user_role not null default 'viewer',
  creator_status      public.creator_status not null default 'none',
  payout_bkash_number text,
  created_at          timestamptz not null default now()
);

create table public.settings (
  id                    int primary key default 1 check (id = 1),
  revenue_share_pct     numeric(5,2) not null default 60 check (revenue_share_pct between 0 and 100),
  default_free_episodes int not null default 3 check (default_free_episodes between 1 and 3),
  updated_at            timestamptz not null default now()
);
insert into public.settings (id) values (1);

create table public.series (
  id                 uuid primary key default gen_random_uuid(),
  creator_id         uuid not null references public.profiles (id) on delete cascade,
  title              text not null check (char_length(title) between 1 and 120),
  description        text not null default '',
  genre              text not null default 'Drama',
  accent_hue         int not null default (floor(random() * 360))::int check (accent_hue between 0 and 359),
  cover_url          text,
  free_episode_count int not null default 3 check (free_episode_count between 1 and 3),
  status             public.content_status not null default 'draft',
  reject_reason      text,
  created_at         timestamptz not null default now(),
  published_at       timestamptz
);
create index on public.series (status, published_at desc);
create index on public.series (creator_id);

create table public.episodes (
  id            uuid primary key default gen_random_uuid(),
  series_id     uuid not null references public.series (id) on delete cascade,
  number        int not null check (number >= 1),
  title         text not null check (char_length(title) between 1 and 120),
  description   text not null default '',
  duration_s    int,
  price_bdt     int not null default 10 check (price_bdt between 0 and 1000),
  status        public.content_status not null default 'draft',
  reject_reason text,
  created_at    timestamptz not null default now(),
  unique (series_id, number)
);
create index on public.episodes (series_id, number);

-- Video location lives in its own table so it can never leak through
-- the public episodes listing. Only owners/admins can read it; playback
-- goes through /api/playback which checks access first.
create table public.episode_media (
  episode_id uuid primary key references public.episodes (id) on delete cascade,
  source     text not null check (source in ('storage', 'url', 'stream')),
  ref        text not null,
  created_at timestamptz not null default now()
);

create table public.payments (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles (id) on delete cascade,
  episode_id          uuid not null references public.episodes (id) on delete restrict,
  amount_bdt          int not null check (amount_bdt > 0),
  provider            text not null check (provider in ('demo', 'bkash', 'razorpay')),
  provider_payment_id text,
  provider_trx_id     text unique,
  payer_account       text,
  status              public.payment_status not null default 'initiated',
  raw                 jsonb,
  created_at          timestamptz not null default now(),
  completed_at        timestamptz
);
create index on public.payments (created_at desc);
create index on public.payments (user_id);
create index on public.payments (status, created_at);

create table public.unlocks (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  episode_id uuid not null references public.episodes (id) on delete cascade,
  payment_id uuid references public.payments (id),
  created_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);

create table public.payouts (
  id          uuid primary key default gen_random_uuid(),
  creator_id  uuid not null references public.profiles (id) on delete cascade,
  amount_bdt  numeric(12,2) not null check (amount_bdt > 0),
  method      text not null default 'bkash',
  reference   text,
  note        text,
  paid_at     timestamptz not null default now(),
  created_by  uuid references public.profiles (id)
);
create index on public.payouts (creator_id);

create table public.earnings (
  id                  uuid primary key default gen_random_uuid(),
  creator_id          uuid not null references public.profiles (id) on delete cascade,
  payment_id          uuid not null unique references public.payments (id),
  episode_id          uuid not null references public.episodes (id),
  gross_bdt           numeric(12,2) not null,
  share_pct           numeric(5,2) not null,
  creator_amount_bdt  numeric(12,2) not null,
  platform_amount_bdt numeric(12,2) not null,
  created_at          timestamptz not null default now()
);
create index on public.earnings (creator_id, created_at desc);

-- ── New user → profile ───────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Helpers ───────────────────────────────────────────────────────────
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Can `p_user` watch episode `p_episode`? Used by the playback endpoint.
create or replace function public.can_watch(p_episode uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.episodes e
    join public.series s on s.id = e.series_id
    left join public.profiles p on p.id = p_user
    where e.id = p_episode
      and (
        p.role = 'admin'
        or s.creator_id = p_user
        or (
          e.status = 'approved' and s.status = 'approved'
          and (
            e.number <= s.free_episode_count
            or exists (select 1 from public.unlocks u where u.episode_id = e.id and u.user_id = p_user)
          )
        )
      )
  );
$$;

-- Atomic, idempotent payment confirmation:
-- payment → success, unlock row, earnings ledger row with the share snapshot.
create or replace function public.confirm_payment(
  p_payment_id uuid,
  p_trx_id     text,
  p_amount     int,
  p_payer      text,
  p_raw        jsonb
) returns public.payments
language plpgsql security definer set search_path = public as $$
declare
  v_pay     public.payments;
  v_creator uuid;
  v_share   numeric(5,2);
  v_creator_amt numeric(12,2);
begin
  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'payment % not found', p_payment_id;
  end if;

  -- Idempotency: a repeated callback returns the existing result.
  if v_pay.status = 'success' then
    return v_pay;
  end if;

  if v_pay.status <> 'initiated' then
    raise exception 'payment % is %', p_payment_id, v_pay.status;
  end if;

  -- Amount mismatch: mark failed and return (raising would roll the update back).
  if p_amount <> v_pay.amount_bdt then
    update public.payments
       set status = 'failed', raw = coalesce(p_raw, '{}'::jsonb) || jsonb_build_object('error', 'amount_mismatch'), completed_at = now()
     where id = p_payment_id
    returning * into v_pay;
    return v_pay;
  end if;

  update public.payments
     set status = 'success', provider_trx_id = p_trx_id, payer_account = p_payer,
         raw = p_raw, completed_at = now()
   where id = p_payment_id
  returning * into v_pay;

  insert into public.unlocks (user_id, episode_id, payment_id)
  values (v_pay.user_id, v_pay.episode_id, v_pay.id)
  on conflict (user_id, episode_id) do nothing;

  select s.creator_id into v_creator
    from public.episodes e join public.series s on s.id = e.series_id
   where e.id = v_pay.episode_id;

  select revenue_share_pct into v_share from public.settings where id = 1;
  v_creator_amt := round(v_pay.amount_bdt * v_share / 100.0, 2);

  insert into public.earnings (creator_id, payment_id, episode_id, gross_bdt, share_pct, creator_amount_bdt, platform_amount_bdt)
  values (v_creator, v_pay.id, v_pay.episode_id, v_pay.amount_bdt, v_share, v_creator_amt, v_pay.amount_bdt - v_creator_amt)
  on conflict (payment_id) do nothing;

  return v_pay;
end $$;

revoke all on function public.confirm_payment(uuid, text, int, text, jsonb) from public, anon, authenticated;
revoke all on function public.can_watch(uuid, uuid) from public, anon, authenticated;
grant execute on function public.confirm_payment(uuid, text, int, text, jsonb) to service_role;
grant execute on function public.can_watch(uuid, uuid) to service_role;

-- ── Grants: clients read only ────────────────────────────────────────
revoke insert, update, delete on all tables in schema public from anon, authenticated;

-- ── Row-Level Security ───────────────────────────────────────────────
alter table public.profiles      enable row level security;
alter table public.settings      enable row level security;
alter table public.series        enable row level security;
alter table public.episodes      enable row level security;
alter table public.episode_media enable row level security;
alter table public.payments      enable row level security;
alter table public.unlocks       enable row level security;
alter table public.payouts       enable row level security;
alter table public.earnings      enable row level security;

create policy "own profile or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

create policy "settings readable" on public.settings
  for select using (true);

create policy "approved series public; own; admin" on public.series
  for select using (status = 'approved' or creator_id = auth.uid() or public.is_admin());

create policy "approved episodes public; own; admin" on public.episodes
  for select using (
    exists (
      select 1 from public.series s
      where s.id = episodes.series_id
        and ((s.status = 'approved' and episodes.status = 'approved') or s.creator_id = auth.uid() or public.is_admin())
    )
  );

create policy "media: owner or admin" on public.episode_media
  for select using (
    public.is_admin() or exists (
      select 1 from public.episodes e join public.series s on s.id = e.series_id
      where e.id = episode_media.episode_id and s.creator_id = auth.uid()
    )
  );

create policy "own payments or admin" on public.payments
  for select using (user_id = auth.uid() or public.is_admin());

create policy "own unlocks or admin" on public.unlocks
  for select using (user_id = auth.uid() or public.is_admin());

create policy "own payouts or admin" on public.payouts
  for select using (creator_id = auth.uid() or public.is_admin());

create policy "own earnings or admin" on public.earnings
  for select using (creator_id = auth.uid() or public.is_admin());

-- ── Storage ───────────────────────────────────────────────────────────
-- videos: private; served via short-lived signed URLs after can_watch().
-- covers: public images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('videos', 'videos', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime']),
  ('covers', 'covers', true,  5242880,  array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
