-- Staff trial: MyDialog and Air Fibre between real colleagues, plus what's needed to run the trial.
--
-- Phase 4 (journeys between colleagues):
--   - contacts: your household and the people you've swapped boosters with, to gift to
--   - gifts to a household member by member id, so members never see each other's numbers
--   - a real daily-puzzles leaderboard of testers, replacing the simulated players
--   - an Air Fibre pool earns Star Points (1 per Rs 100 of the monthly price), once per pool
-- Phase 6 (trial prep):
--   - preferences: name for the leaderboard, 5G or 4G phone, intro seen
--   - feedback and trial events
--   - pool usage that moves on by itself each day (no scheduler: it catches up when the household is opened)
--   - admin functions for the trial runner, for numbers listed in public.admins
--
-- Add yourself as an admin (SQL editor):  insert into public.admins (msisdn) values ('94771234567');
--   (country code, no + or leading 0: Sri Lanka 077 123 4567 -> 94771234567, Malaysia 012 345 6789 -> 60123456789)

-- ─── Profiles: trial preferences, and only the name is editable by its owner ──
alter table public.profiles
  add column if not exists phone_5g     boolean not null default true,
  add column if not exists onboarded_at timestamptz,
  add column if not exists last_seen_at timestamptz;

-- The app never updates profiles directly; preferences go through mydialog_set_prefs(). Without this, a person
-- could change their own msisdn and collect boosters gifted to someone else's number.
revoke update on public.profiles from anon, authenticated;
grant update (display_name) on public.profiles to authenticated;

-- ─── Star Points from Air Fibre and from the trial runner ────────────────────
alter table public.sp_ledger drop constraint if exists sp_ledger_kind_check;
alter table public.sp_ledger add constraint sp_ledger_kind_check
  check (kind in ('welcome', 'daily', 'streak', 'purchase', 'spend', 'airfibre', 'grant'));

-- Vouchers can be switched off without deleting anyone's claims
alter table public.booster_rewards add column if not exists active boolean not null default true;

-- ─── Admins, feedback, events ───────────────────────────────────────────────
create table if not exists public.admins (
  msisdn     text primary key check (msisdn ~ '^(947[0-9]{8}|601[0-9]{8,9})$'),
  created_at timestamptz not null default now()
);

create table if not exists public.feedback (
  id         bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  mood       text check (mood in ('good', 'ok', 'bad')),
  message    text not null check (char_length(message) between 1 and 2000),
  context    jsonb not null default '{}',     -- where they were: mini program, page, screen size
  created_at timestamptz not null default now()
);
create index if not exists feedback_created on public.feedback (created_at desc);

create table if not exists public.trial_events (
  id         bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  name       text not null check (name ~ '^[a-z_]{1,40}$'),
  props      jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists trial_events_created on public.trial_events (created_at desc);
create index if not exists trial_events_profile on public.trial_events (profile_id, created_at desc);

-- No policies: nobody reads these directly. Admins read them through the admin functions.
alter table public.admins       enable row level security;
alter table public.feedback     enable row level security;
alter table public.trial_events enable row level security;

-- ─── Helpers ────────────────────────────────────────────────────────────────
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join public.admins a on a.msisdn = p.msisdn
    where p.id = (select auth.uid())
  )
$$;

create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = 'insufficient_privilege'; end if;
end $$;

-- 94771234567 → '077 ••• 4567', 60123456789 → '012 ••• 6789'
create or replace function public.mask_msisdn(m text) returns text
language sql immutable set search_path = '' as $$
  select case when m is not null then '0' || substr(m, 3, 2) || ' ••• ' || right(m, 4) end
$$;

-- What testers see each other as on the leaderboard and in gifts
create or replace function public.tester_name(p public.profiles) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(trim(p.display_name), ''), 'Tester ' || right(coalesce(p.msisdn, '····'), 4))
$$;

-- The caller's active household (null if none)
create or replace function public.my_household_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.household_members
  where profile_id = (select auth.uid()) and status = 'active' limit 1
$$;

-- ─── Air Fibre pool → Star Points ───────────────────────────────────────────
-- Once per pool, for its owner: 1 point per Rs 100 of the monthly price. A bigger plan tops the entry up;
-- a smaller one never takes points back.
create or replace function public.award_airfibre_points() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  per   int := coalesce((public.sp_rules() ->> 'earnPerLkr')::int, 100);
  pts   int := floor(new.price_lkr / per);
begin
  if pts <= 0 then return new; end if;
  select owner_id into owner from public.households where id = new.household_id;
  insert into public.sp_ledger (profile_id, entry_key, kind, points, label)
  values (owner, 'airfibre:' || new.id, 'airfibre', pts, 'Air Fibre pool · ' || new.size_gb || ' GB')
  on conflict (profile_id, entry_key) do update
    set points = greatest(public.sp_ledger.points, excluded.points), label = excluded.label;
  return new;
end $$;

drop trigger if exists pools_award_points on public.pools;
create trigger pools_award_points
  after insert or update of price_lkr on public.pools
  for each row execute function public.award_airfibre_points();

-- Pools that already exist earn theirs now
insert into public.sp_ledger (profile_id, entry_key, kind, points, label)
select h.owner_id, 'airfibre:' || p.id, 'airfibre', floor(p.price_lkr / 100), 'Air Fibre pool · ' || p.size_gb || ' GB'
from public.pools p join public.households h on h.id = p.household_id
where p.status = 'active' and floor(p.price_lkr / 100) > 0
on conflict (profile_id, entry_key) do nothing;

-- ─── Usage that moves on by itself ──────────────────────────────────────────
-- There's no network feed, so each day every connection with an allocation uses roughly 1/30 of it
-- (between 40% and 160% of that). Run when the household is opened: it fills in the days since last time
-- (at most 14), so a multi-day trial sees people run low without a scheduled job.
alter table public.pools add column if not exists simulated_through date;
update public.pools set simulated_through = (now() at time zone 'Asia/Colombo')::date where simulated_through is null;
alter table public.pools alter column simulated_through set default (now() at time zone 'Asia/Colombo')::date;

insert into public.settings (key, value) values ('daily_usage', '{"enabled": true, "maxCatchUpDays": 14}'::jsonb)
on conflict (key) do nothing;

create or replace function public.catch_up_usage() returns void
language plpgsql security definer set search_path = '' as $$
declare
  cfg   jsonb := coalesce((select value from public.settings where key = 'daily_usage'), '{}');
  hid   uuid := public.my_household_id();
  today date := public.colombo_today();
  pool  public.pools;
  days  int;
begin
  if hid is null or not coalesce((cfg ->> 'enabled')::boolean, true) then return; end if;
  select * into pool from public.pools where household_id = hid and status = 'active' for update skip locked;
  if pool.id is null or pool.simulated_through >= today then return; end if;
  days := least(today - pool.simulated_through, coalesce((cfg ->> 'maxCatchUpDays')::int, 14));

  insert into public.usage_events (pool_id, member_id, mb, recorded_at)
  select pool.id, m.id, greatest(1, floor(a.gb * 1024 / 30.0 * (0.4 + random() * 1.2)))::int,
         ((today - d) + time '20:00') at time zone 'Asia/Colombo'
  from generate_series(0, days - 1) d
  join public.household_members m on m.household_id = hid and m.status = 'active'
  join public.allocations a on a.pool_id = pool.id and a.member_id = m.id
  where a.gb > 0;

  update public.pools set simulated_through = today where id = pool.id;
end $$;

-- ─── Gifts: also to a household member, by member id ────────────────────────
-- p_to: a mobile number (947…/601…), 'member:<household member id>' for someone in your household,
-- or null for a sample contact.
create or replace function public.mydialog_gift(p_booster uuid, p_msisdn text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid    uuid := public.mydialog_uid();
  me     public.profiles;
  b      public.boosters;
  to_p   uuid;
  number text := p_msisdn;
  name   text := left(coalesce(nullif(trim(p_name), ''), 'a friend'), 40);
begin
  select * into me from public.profiles where id = uid;
  select * into b from public.boosters where id = p_booster and owner_id = uid for update;
  if b.id is null or b.status <> 'owned' or b.expires_at <= now() then raise exception 'That booster can''t be gifted'; end if;

  if number like 'member:%' then
    select m.msisdn into number from public.household_members m
    where m.id = substr(number, 8)::uuid and m.household_id = public.my_household_id() and m.kind = 'line';
    if number is null then raise exception 'That person isn''t in your household'; end if;
  end if;
  if number is not null then
    if number !~ '^(947[0-9]{8}|601[0-9]{8,9})$' then raise exception 'Enter a mobile number like 077 123 4567'; end if;
    if number = me.msisdn then raise exception 'That''s your own number'; end if;
    select id into to_p from public.profiles where msisdn = number;
  end if;

  update public.boosters
  set owner_id = to_p,
      pending_msisdn = case when to_p is null then number end,
      source = 'friend',
      note = 'From ' || public.tester_name(me)
  where id = b.id;
  insert into public.booster_gifts (booster_id, from_id, to_id, to_msisdn, to_name, type, tier)
  values (b.id, uid, to_p, number, name, b.type, b.tier);
  insert into public.trial_events (profile_id, name, props)
  values (uid, 'gift_sent', jsonb_build_object('to_tester', to_p is not null, 'household', p_msisdn like 'member:%'));
  return jsonb_build_object('delivered', to_p is not null, 'state', public.mydialog_state());
end $$;

-- ─── State: phase 3's, plus preferences, contacts and the leaderboard ───────
create or replace function public.mydialog_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid    uuid := public.mydialog_uid();
  me     public.profiles;
  rules  jsonb := public.sp_rules();
  today  date := public.colombo_today();
  hid    uuid := public.my_household_id();
  owner  boolean;
  last_d date;
  streak int;
begin
  update public.profiles set last_seen_at = now() where id = uid returning * into me;
  owner := exists (select 1 from public.households where id = hid and owner_id = uid);

  -- First visit: starting test points and a few boosters to try
  insert into public.sp_ledger (profile_id, entry_key, kind, points, label)
  values (uid, 'welcome', 'welcome', (rules ->> 'startingBalance')::int, 'Test Star Points to start with')
  on conflict (profile_id, entry_key) do nothing;
  if found then
    insert into public.boosters (owner_id, type, tier, source, note, expires_at) values
      (uid, 'scroll', 'm30', 'gift',  'Welcome to 5G',     now() + interval '7 days'),
      (uid, 'clutch', 'm30', 'gift',  'Welcome to 5G',     now() + interval '7 days'),
      (uid, 'binge',  'h1',  'gift',  'Loyalty thank-you', now() + interval '7 days');
  end if;

  -- Boosters friends sent to this number before it signed up
  if me.msisdn is not null then
    update public.boosters set owner_id = uid, pending_msisdn = null where pending_msisdn = me.msisdn;
    update public.booster_gifts set to_id = uid where to_msisdn = me.msisdn and to_id is null;
  end if;

  select max(puzzle_date) into last_d from public.sp_ledger where profile_id = uid and kind = 'daily';
  streak := case when last_d is null or last_d < today - 1 then 0 else public.sp_streak_through(uid, last_d) end;

  return jsonb_build_object(
    'profile', jsonb_build_object('id', uid, 'name', coalesce(nullif(me.display_name, ''), ''), 'msisdn', me.msisdn,
      'phone5g', me.phone_5g, 'onboarded', me.onboarded_at is not null, 'isAdmin', public.is_admin()),
    'today', today,
    'rules', rules,
    'balance', public.sp_balance(uid),
    'monthPoints', public.sp_month_points(uid, today),
    'streak', jsonb_build_object('count', streak, 'last', last_d),
    'ledger', coalesce((
      select jsonb_agg(jsonb_build_object('key', entry_key, 'kind', kind, 'points', points, 'requested', requested, 'label', label,
        'tier', reward_tier, 'date', puzzle_date, 'flagged', flagged, 'at', created_at) order by created_at desc, id desc)
      from (select * from public.sp_ledger where profile_id = uid order by created_at desc, id desc limit 60) l), '[]'),
    'boosters', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'type', type, 'tier', tier, 'source', source, 'note', note, 'expiresAt', expires_at)
        order by expires_at)
      from public.boosters where owner_id = uid and status = 'owned' and expires_at > now()), '[]'),
    'running', coalesce((
      select jsonb_agg(jsonb_build_object('type', type, 'startedAt', started, 'endsAt', ends, 'mbTotal', mb))
      from (select type, min(activated_at) started, max(ends_at) ends, sum(public.booster_mb(tier))::int mb
            from public.boosters where owner_id = uid and status = 'active' and ends_at > now() group by type) r), '[]'),
    'giftsSent', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', to_name, 'type', type, 'tier', tier, 'at', created_at,
        'delivered', to_id is not null) order by created_at desc)
      from public.booster_gifts where from_id = uid), '[]'),
    'giftsReceived', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'name', public.tester_name(p),
        'type', g.type, 'tier', g.tier, 'at', g.created_at, 'thanked', g.thanked_at is not null) order by g.created_at desc)
      from public.booster_gifts g join public.profiles p on p.id = g.from_id where g.to_id = uid), '[]'),
    'rewards', coalesce((select jsonb_agg(to_jsonb(r) order by sort_order) from public.booster_rewards r where r.active), '[]'),
    'claimed', coalesce((select jsonb_object_agg(reward_id, booster_id) from public.reward_claims where profile_id = uid), '{}'),
    'results', coalesce((
      select jsonb_agg(jsonb_build_object('game', game, 'date', puzzle_date, 'ms', ms, 'won', won, 'result', result))
      from public.puzzle_results where profile_id = uid and puzzle_date >= today - 7), '[]'),

    -- People to gift to: your household first, then people you've swapped boosters with.
    -- key is what mydialog_gift takes. Household numbers are only shown to the owner.
    'contacts', coalesce((
      select jsonb_agg(c order by c ->> 'sort', c ->> 'name')
      from (
        select jsonb_build_object('key', 'member:' || m.id, 'sort', '1',
                 'name', case when m.role = 'owner' then coalesce(nullif(op.display_name, ''), 'Owner') else m.label end,
                 'number', case when owner then public.mask_msisdn(m.msisdn) end,
                 'hint', case when m.status = 'invited' then 'Household · invited' else 'Household' end,
                 'tester', m.profile_id is not null) c
        from public.household_members m
        join public.households h on h.id = m.household_id
        left join public.profiles op on op.id = h.owner_id
        where m.household_id = hid and m.kind = 'line' and m.msisdn is not null
          and m.profile_id is distinct from uid and m.msisdn is distinct from me.msisdn
        union all
        select jsonb_build_object('key', x.msisdn, 'sort', '2', 'name', x.name, 'number', public.mask_msisdn(x.msisdn),
                 'hint', case when x.tester then 'Tester' else 'Not in the trial yet' end, 'tester', x.tester)
        from (
          select distinct on (msisdn) msisdn, name, tester from (
            select g.to_msisdn msisdn, g.to_name name, g.to_id is not null tester, g.created_at at
            from public.booster_gifts g where g.from_id = uid and g.to_msisdn is not null
            union all
            select p.msisdn, public.tester_name(p), true, g.created_at
            from public.booster_gifts g join public.profiles p on p.id = g.from_id
            where g.to_id = uid and p.msisdn is not null
          ) s
          where msisdn is distinct from me.msisdn
            and msisdn not in (select hm.msisdn from public.household_members hm where hm.household_id = hid and hm.msisdn is not null)
          order by msisdn, at desc
        ) x
      ) all_contacts), '[]'),

    -- Today's leaderboard: every tester who has played today (names only)
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('name', public.tester_name(p), 'you', p.id = uid, 'results', r.results))
      from (
        select profile_id, jsonb_object_agg(game, result || jsonb_build_object('ms', ms, 'won', won)) results
        from public.puzzle_results where puzzle_date = today group by profile_id
        order by min(created_at) limit 100
      ) r join public.profiles p on p.id = r.profile_id), '[]')
  );
end $$;

-- ─── Preferences, feedback, events ──────────────────────────────────────────
-- Any argument left null stays as it is.
create or replace function public.mydialog_set_prefs(p_name text, p_phone_5g boolean, p_onboarded boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.mydialog_uid();
begin
  if p_name is not null and char_length(trim(p_name)) not between 1 and 40 then
    raise exception 'Your name must be 1-40 characters';
  end if;
  update public.profiles set
    display_name = coalesce(nullif(trim(p_name), ''), display_name),
    phone_5g     = coalesce(p_phone_5g, phone_5g),
    onboarded_at = case when p_onboarded then coalesce(onboarded_at, now()) else onboarded_at end
  where id = uid;
  if p_onboarded then
    insert into public.trial_events (profile_id, name) values (uid, 'onboarded');
  end if;
  return public.mydialog_state();
end $$;

create or replace function public.mydialog_feedback(p_message text, p_mood text, p_context jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.mydialog_uid();
begin
  if (select count(*) from public.feedback where profile_id = uid and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'Thanks! That''s a lot of feedback for one hour. Try again a bit later.';
  end if;
  insert into public.feedback (profile_id, mood, message, context)
  values (uid, p_mood, left(trim(p_message), 2000), coalesce(p_context, '{}'));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.mydialog_event(p_name text, p_props jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.mydialog_uid();
begin
  if pg_column_size(coalesce(p_props, '{}')) > 2000 then raise exception 'Event too large'; end if;
  insert into public.trial_events (profile_id, name, props) values (uid, p_name, coalesce(p_props, '{}'));
  return jsonb_build_object('ok', true);
end $$;

-- ─── Admin (numbers in public.admins only) ──────────────────────────────────
create or replace function public.admin_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare today date := public.colombo_today();
begin
  perform public.require_admin();
  return jsonb_build_object(
    'today', today,
    'testers', coalesce((
      select jsonb_agg(t order by t ->> 'lastSeen' desc nulls last) from (
        select jsonb_build_object(
          'id', p.id, 'name', p.display_name, 'msisdn', p.msisdn, 'joined', p.created_at, 'lastSeen', p.last_seen_at,
          'onboarded', p.onboarded_at is not null, 'phone5g', p.phone_5g,
          'balance', public.sp_balance(p.id),
          'boosters', (select count(*) from public.boosters b where b.owner_id = p.id and b.status = 'owned' and b.expires_at > now()),
          'activated', (select count(*) from public.boosters b where b.owner_id = p.id and b.activated_at is not null),
          'bought', (select count(*) from public.sp_ledger l where l.profile_id = p.id and l.kind in ('purchase', 'spend')),
          'giftsSent', (select count(*) from public.booster_gifts g where g.from_id = p.id),
          'giftsReceived', (select count(*) from public.booster_gifts g where g.to_id = p.id),
          'puzzleDays', (select count(distinct puzzle_date) from public.puzzle_results r where r.profile_id = p.id),
          'lastPuzzle', (select max(puzzle_date) from public.puzzle_results r where r.profile_id = p.id),
          'chests', (select count(*) from public.sp_ledger l where l.profile_id = p.id and l.kind = 'daily'),
          'flagged', (select count(*) from public.sp_ledger l where l.profile_id = p.id and l.flagged),
          'household', (select h.name || case when h.owner_id = p.id then ' (owner)' else '' end
                        from public.household_members m join public.households h on h.id = m.household_id
                        where m.profile_id = p.id and m.status = 'active' limit 1),
          'feedback', (select count(*) from public.feedback f where f.profile_id = p.id)
        ) t
        from public.profiles p
      ) x), '[]'),
    'feedback', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'at', f.created_at, 'mood', f.mood, 'message', f.message, 'context', f.context,
        'name', public.tester_name(p), 'msisdn', p.msisdn) order by f.created_at desc)
      from (select * from public.feedback order by created_at desc limit 200) f join public.profiles p on p.id = f.profile_id), '[]'),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d,
        'active', (select count(distinct profile_id) from public.trial_events e where e.name = 'app_open' and (e.created_at at time zone 'Asia/Colombo')::date = d),
        'puzzlers', (select count(distinct profile_id) from public.puzzle_results r where r.puzzle_date = d),
        'chests', (select count(*) from public.sp_ledger l where l.kind = 'daily' and l.puzzle_date = d),
        'gifts', (select count(*) from public.booster_gifts g where (g.created_at at time zone 'Asia/Colombo')::date = d),
        'activations', (select count(*) from public.boosters b where (b.activated_at at time zone 'Asia/Colombo')::date = d),
        'dataRequests', (select count(*) from public.data_requests q where (q.created_at at time zone 'Asia/Colombo')::date = d),
        'feedback', (select count(*) from public.feedback f where (f.created_at at time zone 'Asia/Colombo')::date = d)
      ) order by d desc)
      from generate_series(0, 13) i, lateral (select today - i d) x), '[]'),
    'rewards', coalesce((select jsonb_agg(to_jsonb(r) order by sort_order) from public.booster_rewards r), '[]'),
    'admins', coalesce((select jsonb_agg(msisdn order by created_at) from public.admins), '[]')
  );
end $$;

-- Give (or take, if negative) test points. p_profile null: every tester.
create or replace function public.admin_grant_points(p_profile uuid, p_points int, p_note text) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform public.require_admin();
  if p_points = 0 or abs(p_points) > 10000 then raise exception 'Points must be between -10000 and 10000, and not 0'; end if;
  insert into public.sp_ledger (profile_id, entry_key, kind, points, label)
  select p.id, 'grant:' || gen_random_uuid(), 'grant', p_points, left(coalesce(nullif(trim(p_note), ''), 'From the trial team'), 60)
  from public.profiles p where p_profile is null or p.id = p_profile;
  get diagnostics n = row_count;
  return n;
end $$;

-- Give a booster. p_profile null: every tester.
create or replace function public.admin_grant_booster(p_profile uuid, p_type public.booster_type, p_tier public.booster_tier, p_note text)
returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform public.require_admin();
  insert into public.boosters (owner_id, type, tier, source, note, expires_at)
  select p.id, p_type, p_tier, 'campaign', left(coalesce(nullif(trim(p_note), ''), 'From the trial team'), 60), now() + interval '7 days'
  from public.profiles p where p_profile is null or p.id = p_profile;
  get diagnostics n = row_count;
  return n;
end $$;

-- Start a tester's MyDialog over: points, boosters, gifts, vouchers, puzzles and intro. Their household stays.
create or replace function public.admin_reset_tester(p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  delete from public.sp_ledger      where profile_id = p_profile;
  delete from public.reward_claims  where profile_id = p_profile;
  delete from public.puzzle_results where profile_id = p_profile;
  delete from public.booster_gifts  where from_id = p_profile or to_id = p_profile;
  delete from public.boosters       where owner_id = p_profile;
  update public.profiles set onboarded_at = null where id = p_profile;
end $$;

-- Add or change a voucher on the Rewards page, or switch one off.
create or replace function public.admin_save_reward(p_id text, p_title text, p_subtitle text, p_type public.booster_type,
  p_tier public.booster_tier, p_days_left int, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if p_id !~ '^[a-z0-9-]{2,30}$' then raise exception 'Voucher id: 2-30 lowercase letters, numbers or dashes'; end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 40 then raise exception 'Title must be 1-40 characters'; end if;
  insert into public.booster_rewards (id, source, type, tier, title, subtitle, days_left, active, sort_order)
  values (p_id, 'campaign', p_type, p_tier, trim(p_title), coalesce(trim(p_subtitle), ''), p_days_left, coalesce(p_active, true),
          coalesce((select max(sort_order) + 1 from public.booster_rewards), 0))
  on conflict (id) do update set title = excluded.title, subtitle = excluded.subtitle, type = excluded.type, tier = excluded.tier,
    days_left = excluded.days_left, active = excluded.active, soon_days = null, locked = null;
end $$;

-- Rows for CSV export: 'events' or 'results' (testers and feedback come from admin_overview)
create or replace function public.admin_export(p_what text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if p_what = 'events' then
    return coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'msisdn', p.msisdn, 'name', p.display_name,
      'event', e.name, 'props', e.props) order by e.created_at desc)
      from (select * from public.trial_events order by created_at desc limit 20000) e join public.profiles p on p.id = e.profile_id), '[]');
  elsif p_what = 'results' then
    return coalesce((select jsonb_agg(jsonb_build_object('date', r.puzzle_date, 'msisdn', p.msisdn, 'name', p.display_name,
      'game', r.game, 'ms', r.ms, 'won', r.won, 'at', r.created_at) order by r.created_at desc)
      from public.puzzle_results r join public.profiles p on p.id = r.profile_id), '[]');
  end if;
  raise exception 'Unknown export';
end $$;

-- ─── Who can call what ──────────────────────────────────────────────────────
revoke execute on function public.is_admin()                        from public, anon;
revoke execute on function public.require_admin()                   from public, anon, authenticated;
revoke execute on function public.my_household_id()                 from public, anon, authenticated;
revoke execute on function public.award_airfibre_points()           from public, anon, authenticated;
revoke execute on function public.catch_up_usage()                  from public, anon;
revoke execute on function public.mydialog_set_prefs(text, boolean, boolean) from public, anon;
revoke execute on function public.mydialog_feedback(text, text, jsonb)       from public, anon;
revoke execute on function public.mydialog_event(text, jsonb)                from public, anon;
revoke execute on function public.admin_overview()                                   from public, anon;
revoke execute on function public.admin_grant_points(uuid, int, text)                from public, anon;
revoke execute on function public.admin_grant_booster(uuid, public.booster_type, public.booster_tier, text) from public, anon;
revoke execute on function public.admin_reset_tester(uuid)                           from public, anon;
revoke execute on function public.admin_save_reward(text, text, text, public.booster_type, public.booster_tier, int, boolean) from public, anon;
revoke execute on function public.admin_export(text)                                 from public, anon;
grant execute on function public.is_admin()                         to authenticated;
grant execute on function public.catch_up_usage()                   to authenticated;
grant execute on function public.mydialog_set_prefs(text, boolean, boolean) to authenticated;
grant execute on function public.mydialog_feedback(text, text, jsonb)       to authenticated;
grant execute on function public.mydialog_event(text, jsonb)                to authenticated;
grant execute on function public.admin_overview()                                   to authenticated;
grant execute on function public.admin_grant_points(uuid, int, text)                to authenticated;
grant execute on function public.admin_grant_booster(uuid, public.booster_type, public.booster_tier, text) to authenticated;
grant execute on function public.admin_reset_tester(uuid)                           to authenticated;
grant execute on function public.admin_save_reward(text, text, text, public.booster_type, public.booster_tier, int, boolean) to authenticated;
grant execute on function public.admin_export(text)                                 to authenticated;
