-- MyDialog / 5G Boosters / Daily Puzzles for signed-in testers.
--
-- Star Points (a ledger), boosters (what you own and what's running), gifts between testers, free-booster
-- vouchers and puzzle results. The browser never writes these tables: every change goes through the
-- mydialog_* functions below, which hold the rules from docs/puzzle-star-points-economics.md (chest draw,
-- monthly cap, streak bonus, the 100 points that stay in the account), so clearing a browser can't bend them.
-- These are TEST points for the prototype, not the customer's real Dialog Star Points.
--
-- Demo mode doesn't use any of this: it keeps its data in the browser (see public/mydialog/index.html).
-- Every mutating function returns the caller's whole state (mydialog_state()), so the page redraws from one answer.

-- ─── Types ──────────────────────────────────────────────────────────────────
create type public.booster_type   as enum ('scroll', 'clutch', 'binge');   -- social, games, streaming
create type public.booster_tier   as enum ('m30', 'h1', 'h3', 'h6', 'h12');
create type public.booster_source as enum ('gift', 'campaign', 'coins', 'paid', 'friend');
create type public.booster_status as enum ('owned', 'active');              -- active: switched on, runs until ends_at

-- ─── Rules (editable, like the other settings) ──────────────────────────────
insert into public.settings (key, value) values ('star_points', jsonb_build_object(
  'chestAfter', 2,                -- finished puzzles that unlock the day's chest
  'dailyRewardTable', jsonb_build_array(
    jsonb_build_object('label', 'Standard', 'points', 1,  'probability', 0.85),
    jsonb_build_object('label', 'Lucky',    'points', 3,  'probability', 0.12),
    jsonb_build_object('label', 'Jackpot',  'points', 10, 'probability', 0.03)),
  'streakLengthDays', 7,
  'streakBonusPoints', 5,
  'monthlyCap', 40,               -- puzzle points per calendar month, per account (a stand-in for per NIC)
  'minimumBalance', 100,          -- points that always stay in the account
  'startingBalance', 168,         -- test points every tester starts with
  'earnPerLkr', 100,              -- 1 point per Rs 100 on boosters bought with cash
  'flagSetUnderSeconds', 45       -- a day's set finished faster than this is flagged for review
)) on conflict (key) do nothing;

-- ─── Tables ─────────────────────────────────────────────────────────────────
create table public.sp_ledger (
  id          bigint generated always as identity primary key,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  entry_key   text not null,               -- idempotency: 'welcome', 'daily:2026-12-06', 'spend:<booster id>' …
  kind        text not null check (kind in ('welcome', 'daily', 'streak', 'purchase', 'spend')),
  points      int  not null,               -- signed: spending is negative
  requested   int,                         -- puzzle awards: what the draw asked for before the monthly cap
  label       text not null,
  reward_tier text,                        -- Standard | Lucky | Jackpot
  puzzle_date date,                        -- Asia/Colombo date of the puzzles it pays for
  set_ms      int,
  flagged     boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (profile_id, entry_key)
);

create table public.boosters (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid references public.profiles (id) on delete cascade, -- null once given away
  pending_msisdn text,                    -- gifted to a number that hasn't signed up yet; theirs when they do
  type           public.booster_type   not null,
  tier           public.booster_tier   not null,
  source         public.booster_source not null,
  note           text,
  status         public.booster_status not null default 'owned',
  expires_at     timestamptz not null,    -- use it by
  activated_at   timestamptz,
  ends_at        timestamptz,             -- when an active booster stops
  created_at     timestamptz not null default now()
);
create index on public.boosters (owner_id);
create index on public.boosters (pending_msisdn) where pending_msisdn is not null;

create table public.booster_gifts (
  id         uuid primary key default gen_random_uuid(),
  booster_id uuid references public.boosters (id) on delete set null,
  from_id    uuid not null references public.profiles (id) on delete cascade,
  to_id      uuid references public.profiles (id) on delete set null,  -- null until they sign up (or a demo contact)
  to_msisdn  text,
  to_name    text not null,
  type       public.booster_type not null,
  tier       public.booster_tier not null,
  thanked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.booster_gifts (from_id);
create index on public.booster_gifts (to_id);

-- Free-booster vouchers on the Rewards page. Edit these rows to run a campaign.
create table public.booster_rewards (
  id         text primary key,
  source     text not null check (source in ('dialog', 'campaign')),
  type       public.booster_type not null,
  tier       public.booster_tier not null,
  title      text not null,
  subtitle   text not null default '',
  days_left  int,                -- "Claim within N days" shown on the voucher
  pct        int,                -- "% claimed" bar on limited vouchers
  soon_days  int,                -- not open yet: "Starts in N days"
  locked     text,               -- not open yet: what unlocks it, e.g. 'Reload'
  sort_order int not null default 0
);
insert into public.booster_rewards (id, source, type, tier, title, subtitle, days_left, pct, soon_days, locked, sort_order) values
  ('loyal',   'dialog',   'binge',  'h1',  'Loyalty treat',      'Thanks for 3 years with Dialog',      2, null, null, null, 1),
  ('match',   'campaign', 'binge',  'm30', 'Big Match Week',     'Watch the 2nd T20I in HD',            1, 82,   null, null, 2),
  ('welcome', 'dialog',   'scroll', 'h1',  'Welcome to 5G',      'Your first month on a 5G phone',      6, null, null, null, 3),
  ('stars',   'dialog',   'clutch', 'm30', 'Star Points member', 'For finishing a 7-day puzzle streak', 5, 41,   null, null, 4),
  ('gamer',   'campaign', 'clutch', 'h1',  'Weekend Gamer',      'Ranked weekend, Saturday to Sunday',  null, null, 2, null, 5),
  ('reload',  'campaign', 'binge',  'h1',  'Reload & Binge',     'Reload Rs 500 this week to unlock',   null, null, null, 'Reload', 6);

create table public.reward_claims (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  reward_id  text not null references public.booster_rewards (id) on delete cascade,
  booster_id uuid references public.boosters (id) on delete set null,
  claimed_at timestamptz not null default now(),
  primary key (profile_id, reward_id)
);

create table public.puzzle_results (
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  game        text not null check (game in ('rush', 'mines', 'olinda')),
  puzzle_date date not null,          -- Asia/Colombo
  ms          int  not null check (ms >= 0),
  won         boolean not null default true,
  result      jsonb not null default '{}',
  created_at  timestamptz not null default now(),
  primary key (profile_id, game, puzzle_date)   -- the first finish of the day is the one that counts
);

-- ─── Row-level security: read your own rows; all writes go through the functions ───
alter table public.sp_ledger       enable row level security;
alter table public.boosters        enable row level security;
alter table public.booster_gifts   enable row level security;
alter table public.booster_rewards enable row level security;
alter table public.reward_claims   enable row level security;
alter table public.puzzle_results  enable row level security;
create policy "own points"   on public.sp_ledger      for select using (profile_id = (select auth.uid()));
create policy "own boosters" on public.boosters       for select using (owner_id = (select auth.uid()));
create policy "own gifts"    on public.booster_gifts  for select using (from_id = (select auth.uid()) or to_id = (select auth.uid()));
create policy "catalogue readable" on public.booster_rewards for select using (true);
create policy "own claims"   on public.reward_claims  for select using (profile_id = (select auth.uid()));
create policy "own results"  on public.puzzle_results for select using (profile_id = (select auth.uid()));

-- ─── Helpers ────────────────────────────────────────────────────────────────
create function public.colombo_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Colombo')::date $$;

create function public.sp_rules() returns jsonb
language sql stable set search_path = '' as $$ select value from public.settings where key = 'star_points' $$;

create function public.mydialog_uid() returns uuid
language plpgsql stable set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Sign in first' using errcode = 'insufficient_privilege'; end if;
  return uid;
end $$;

create function public.booster_minutes(t public.booster_tier) returns int
language sql immutable set search_path = '' as $$
  select case t when 'm30' then 30 when 'h1' then 60 when 'h3' then 180 when 'h6' then 360 else 720 end
$$;

create function public.booster_mb(t public.booster_tier) returns int
language sql immutable set search_path = '' as $$
  select case t when 'm30' then 500 when 'h1' then 1024 when 'h3' then 3072 when 'h6' then 6144 else 12288 end
$$;

create function public.booster_label(ty public.booster_type, t public.booster_tier) returns text
language sql immutable set search_path = '' as $$
  select initcap(ty::text) || ' Booster · ' ||
    case t when 'm30' then '30 min' when 'h1' then '1 hour' when 'h3' then '3 hours' when 'h6' then '6 hours' else '12 hours' end
$$;

create function public.sp_balance(uid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(points), 0)::int from public.sp_ledger where profile_id = uid
$$;

-- Puzzle points already paid in the calendar month of d (daily rewards and streak bonuses count toward the cap)
create function public.sp_month_points(uid uuid, d date) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(points), 0)::int from public.sp_ledger
  where profile_id = uid and kind in ('daily', 'streak') and date_trunc('month', puzzle_date) = date_trunc('month', d)
$$;

-- Streak as of day d: consecutive days with a daily reward ending on d, counted since the last streak bonus.
-- The counter goes back to 0 after the bonus is paid, or after a missed day.
create function public.sp_streak_through(uid uuid, d date) returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  n int := 0;
  day date := d;
begin
  loop
    exit when not exists (select 1 from public.sp_ledger where profile_id = uid and kind = 'daily' and puzzle_date = day);
    exit when exists (select 1 from public.sp_ledger where profile_id = uid and kind = 'streak' and puzzle_date = day);
    n := n + 1;
    day := day - 1;
  end loop;
  return n;
end $$;

-- ─── State: everything the MyDialog page needs, in one answer ──────────────
create function public.mydialog_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid    uuid := public.mydialog_uid();
  me     public.profiles;
  rules  jsonb := public.sp_rules();
  today  date := public.colombo_today();
  last_d date;
  streak int;
begin
  select * into me from public.profiles where id = uid;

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
    'profile', jsonb_build_object('id', uid, 'name', coalesce(nullif(me.display_name, ''), ''), 'msisdn', me.msisdn),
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
      select jsonb_agg(jsonb_build_object('id', id, 'name', to_name, 'type', type, 'tier', tier, 'at', created_at) order by created_at desc)
      from public.booster_gifts where from_id = uid), '[]'),
    'giftsReceived', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'name', coalesce(nullif(p.display_name, ''), p.msisdn, 'A friend'),
        'type', g.type, 'tier', g.tier, 'at', g.created_at, 'thanked', g.thanked_at is not null) order by g.created_at desc)
      from public.booster_gifts g join public.profiles p on p.id = g.from_id where g.to_id = uid), '[]'),
    'rewards', coalesce((select jsonb_agg(to_jsonb(r) order by sort_order) from public.booster_rewards r), '[]'),
    'claimed', coalesce((select jsonb_object_agg(reward_id, booster_id) from public.reward_claims where profile_id = uid), '{}'),
    'results', coalesce((
      select jsonb_agg(jsonb_build_object('game', game, 'date', puzzle_date, 'ms', ms, 'won', won, 'result', result))
      from public.puzzle_results where profile_id = uid and puzzle_date >= today - 7), '[]')
  );
end $$;

-- ─── Puzzles ────────────────────────────────────────────────────────────────
-- A finished puzzle, for today (Asia/Colombo). The first finish of the day counts; later ones are ignored.
create function public.mydialog_record_result(p_game text, p_ms int, p_won boolean, p_result jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.mydialog_uid();
begin
  insert into public.puzzle_results (profile_id, game, puzzle_date, ms, won, result)
  values (uid, p_game, public.colombo_today(), greatest(coalesce(p_ms, 0), 0), coalesce(p_won, true), coalesce(p_result, '{}'))
  on conflict do nothing;
  return public.mydialog_state();
end $$;

-- Open the chest for day p_day (today, or yesterday's left unopened): draws the reward, applies the monthly cap,
-- adds the day to the streak and pays the streak bonus on day 7. Opening twice never pays twice.
create function public.mydialog_open_chest(p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid      uuid := public.mydialog_uid();
  rules    jsonb := public.sp_rules();
  today    date := public.colombo_today();
  solved   int;
  set_ms   int;
  r        float8 := random();
  tier     jsonb;
  used     int;
  cap      int := (rules ->> 'monthlyCap')::int;
  pts      int;
  daily    public.sp_ledger;
  bonus    public.sp_ledger;
  streak   int;
  bpts     int;
begin
  if p_day is null or p_day not in (today, today - 1) then raise exception 'Only today''s or yesterday''s chest can be opened'; end if;
  select count(*), coalesce(sum(ms), 0) into solved, set_ms from public.puzzle_results where profile_id = uid and puzzle_date = p_day;
  if solved < (rules ->> 'chestAfter')::int then
    raise exception 'Finish % of the day''s puzzles to unlock the chest', rules ->> 'chestAfter';
  end if;
  if exists (select 1 from public.sp_ledger where profile_id = uid and entry_key = 'daily:' || p_day) then
    return jsonb_build_object('opened', null, 'state', public.mydialog_state());
  end if;

  -- the draw: Standard / Lucky / Jackpot by probability
  for tier in select * from jsonb_array_elements(rules -> 'dailyRewardTable') loop
    r := r - (tier ->> 'probability')::float8;
    exit when r < 0;
  end loop;

  used := public.sp_month_points(uid, p_day);
  pts  := least((tier ->> 'points')::int, greatest(0, cap - used));
  insert into public.sp_ledger (profile_id, entry_key, kind, points, requested, label, reward_tier, puzzle_date, set_ms, flagged)
  values (uid, 'daily:' || p_day, 'daily', pts, (tier ->> 'points')::int, 'Daily Puzzles · ' || (tier ->> 'label'), tier ->> 'label',
          p_day, set_ms, set_ms < (rules ->> 'flagSetUnderSeconds')::int * 1000)
  returning * into daily;

  streak := public.sp_streak_through(uid, p_day);
  if streak >= (rules ->> 'streakLengthDays')::int then
    bpts := least((rules ->> 'streakBonusPoints')::int, greatest(0, cap - used - pts));
    insert into public.sp_ledger (profile_id, entry_key, kind, points, requested, label, puzzle_date)
    values (uid, 'streak:' || p_day, 'streak', bpts, (rules ->> 'streakBonusPoints')::int,
            (rules ->> 'streakLengthDays') || '-day puzzle streak', p_day)
    returning * into bonus;
    streak := 0;
  end if;

  return jsonb_build_object(
    'opened', jsonb_build_object(
      'day', p_day, 'tier', tier ->> 'label', 'points', daily.points, 'requested', daily.requested,
      'bonus', case when bonus.id is null then null else jsonb_build_object('points', bonus.points, 'requested', bonus.requested) end,
      'streak', jsonb_build_object('count', streak, 'last', p_day)),
    'state', public.mydialog_state());
end $$;

-- ─── Boosters ───────────────────────────────────────────────────────────────
-- 30 minutes for 50 points (never dipping into the 100 that stay), or 3 / 6 / 12 hours for cash, which earns
-- 1 point per Rs 100. Cash here is pretend: nothing is charged.
create function public.mydialog_buy_booster(p_type public.booster_type, p_tier public.booster_tier) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid   uuid := public.mydialog_uid();
  rules jsonb := public.sp_rules();
  price int := case p_tier when 'h3' then 149 when 'h6' then 249 when 'h12' then 399 end;
  coins int := case p_tier when 'm30' then 50 end;
  room  int;
  b     public.boosters;
  earn  int := 0;
begin
  if price is null and coins is null then raise exception 'That booster isn''t for sale'; end if;
  if coins is not null then
    room := public.sp_balance(uid) - (rules ->> 'minimumBalance')::int;
    if room < coins then
      raise exception 'You need % more Star Points. % always stay in your account.', coins - greatest(room, 0), rules ->> 'minimumBalance';
    end if;
  end if;

  insert into public.boosters (owner_id, type, tier, source, expires_at)
  values (uid, p_type, p_tier, case when coins is null then 'paid' else 'coins' end::public.booster_source,
          now() + case when coins is null then interval '30 days' else interval '7 days' end)
  returning * into b;

  if coins is not null then
    insert into public.sp_ledger (profile_id, entry_key, kind, points, label)
    values (uid, 'spend:' || b.id, 'spend', -coins, public.booster_label(p_type, p_tier));
  else
    earn := price / (rules ->> 'earnPerLkr')::int;
    if earn > 0 then
      insert into public.sp_ledger (profile_id, entry_key, kind, points, label)
      values (uid, 'purchase:' || b.id, 'purchase', earn, public.booster_label(p_type, p_tier) || ' (Rs ' || price || ')');
    end if;
  end if;
  return jsonb_build_object('boosterId', b.id, 'earned', earn, 'state', public.mydialog_state());
end $$;

-- Switch a booster on. If one of the same type is already running, this adds its time on the end.
create function public.mydialog_activate(p_booster uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid     uuid := public.mydialog_uid();
  b       public.boosters;
  run_end timestamptz;
begin
  select * into b from public.boosters where id = p_booster and owner_id = uid for update;
  if b.id is null or b.status <> 'owned' then raise exception 'That booster isn''t in your boosters'; end if;
  if b.expires_at <= now() then raise exception 'That booster has expired'; end if;
  select max(ends_at) into run_end from public.boosters where owner_id = uid and type = b.type and status = 'active' and ends_at > now();
  update public.boosters
  set status = 'active', activated_at = now(),
      ends_at = greatest(now(), coalesce(run_end, now())) + make_interval(mins => public.booster_minutes(b.tier))
  where id = b.id;
  return jsonb_build_object('extended', run_end is not null, 'state', public.mydialog_state());
end $$;

-- Gift a booster. p_msisdn is 947XXXXXXXX or 601XXXXXXXX(X): a tester with that number gets it now, anyone
-- else when they sign up. Without a number (the demo's sample contacts) it simply leaves your boosters.
create function public.mydialog_gift(p_booster uuid, p_msisdn text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid  uuid := public.mydialog_uid();
  me   public.profiles;
  b    public.boosters;
  to_p uuid;
  name text := left(coalesce(nullif(trim(p_name), ''), p_msisdn, 'a friend'), 40);
begin
  select * into me from public.profiles where id = uid;
  select * into b from public.boosters where id = p_booster and owner_id = uid for update;
  if b.id is null or b.status <> 'owned' or b.expires_at <= now() then raise exception 'That booster can''t be gifted'; end if;
  if p_msisdn is not null then
    if p_msisdn !~ '^(947[0-9]{8}|601[0-9]{8,9})$' then raise exception 'Enter a mobile number like 077 123 4567'; end if;
    if p_msisdn = me.msisdn then raise exception 'That''s your own number'; end if;
    select id into to_p from public.profiles where msisdn = p_msisdn;
  end if;

  update public.boosters
  set owner_id = to_p,
      pending_msisdn = case when to_p is null then p_msisdn end,
      source = 'friend',
      note = 'From ' || coalesce(nullif(me.display_name, ''), 'a friend')
  where id = b.id;
  insert into public.booster_gifts (booster_id, from_id, to_id, to_msisdn, to_name, type, tier)
  values (b.id, uid, to_p, p_msisdn, name, b.type, b.tier);
  return jsonb_build_object('delivered', to_p is not null, 'state', public.mydialog_state());
end $$;

create function public.mydialog_thank(p_gift uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.mydialog_uid();
begin
  update public.booster_gifts set thanked_at = coalesce(thanked_at, now()) where id = p_gift and to_id = uid;
  return public.mydialog_state();
end $$;

-- Claim a free booster from a voucher (once per voucher).
create function public.mydialog_claim_reward(p_reward text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.mydialog_uid();
  r   public.booster_rewards;
  b   uuid;
begin
  select * into r from public.booster_rewards where id = p_reward;
  if r.id is null then raise exception 'That voucher doesn''t exist'; end if;
  if r.soon_days is not null or r.locked is not null then raise exception 'That voucher isn''t open yet'; end if;
  if exists (select 1 from public.reward_claims where profile_id = uid and reward_id = r.id) then
    return jsonb_build_object('boosterId', null, 'state', public.mydialog_state());
  end if;
  insert into public.boosters (owner_id, type, tier, source, note, expires_at)
  values (uid, r.type, r.tier, case when r.source = 'dialog' then 'gift' else 'campaign' end::public.booster_source, r.title,
          now() + interval '7 days')
  returning id into b;
  insert into public.reward_claims (profile_id, reward_id, booster_id) values (uid, r.id, b);
  return jsonb_build_object('boosterId', b, 'state', public.mydialog_state());
end $$;

-- ─── Who can call what ──────────────────────────────────────────────────────
revoke execute on function public.sp_balance(uuid)              from public, anon, authenticated;
revoke execute on function public.sp_month_points(uuid, date)   from public, anon, authenticated;
revoke execute on function public.sp_streak_through(uuid, date) from public, anon, authenticated;
revoke execute on function public.mydialog_state()                                              from public, anon;
revoke execute on function public.mydialog_record_result(text, int, boolean, jsonb)            from public, anon;
revoke execute on function public.mydialog_open_chest(date)                                     from public, anon;
revoke execute on function public.mydialog_buy_booster(public.booster_type, public.booster_tier) from public, anon;
revoke execute on function public.mydialog_activate(uuid)                                       from public, anon;
revoke execute on function public.mydialog_gift(uuid, text, text)                               from public, anon;
revoke execute on function public.mydialog_thank(uuid)                                          from public, anon;
revoke execute on function public.mydialog_claim_reward(text)                                   from public, anon;
grant execute on function public.mydialog_state()                                              to authenticated;
grant execute on function public.mydialog_record_result(text, int, boolean, jsonb)            to authenticated;
grant execute on function public.mydialog_open_chest(date)                                     to authenticated;
grant execute on function public.mydialog_buy_booster(public.booster_type, public.booster_tier) to authenticated;
grant execute on function public.mydialog_activate(uuid)                                       to authenticated;
grant execute on function public.mydialog_gift(uuid, text, text)                               to authenticated;
grant execute on function public.mydialog_thank(uuid)                                          to authenticated;
grant execute on function public.mydialog_claim_reward(text)                                   to authenticated;
