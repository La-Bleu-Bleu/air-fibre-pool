-- New booster prices: each type has its own, and the paid sizes are 1, 3 and 6 hours (12 hours is no longer sold).
--
--             30 min (Star Points)   1 hour   3 hours   6 hours
--   Scroll    30                     Rs 55    Rs 155    Rs 305
--   Play      15                     Rs 25    Rs 65     Rs 130
--   Stream    35                     Rs 65    Rs 185    Rs 365
--
-- 30 min is bought with Star Points only, as many points as its Rs price (1 point = Rs 1).
-- The h12 tier stays in the enum so boosters already granted or gifted keep working.
-- Same prices as PRICES in public/mydialog/index.html. `create or replace` keeps the existing grants.

create or replace function public.mydialog_buy_booster(p_type public.booster_type, p_tier public.booster_tier) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid   uuid := public.mydialog_uid();
  rules jsonb := public.sp_rules();
  price int := case p_type
    when 'scroll' then case p_tier when 'h1' then 55 when 'h3' then 155 when 'h6' then 305 end
    when 'clutch' then case p_tier when 'h1' then 25 when 'h3' then 65  when 'h6' then 130 end
    when 'binge'  then case p_tier when 'h1' then 65 when 'h3' then 185 when 'h6' then 365 end
  end;
  coins int := case when p_tier = 'm30' then case p_type when 'scroll' then 30 when 'clutch' then 15 when 'binge' then 35 end end;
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
