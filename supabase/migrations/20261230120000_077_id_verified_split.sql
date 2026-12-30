-- 077 — the ID-verified split (owner order, Dec 30, 2026: "faca como o Sniffies").
--
-- The 18+ gate is now the member's own confirmation: the DOB gate at entry plus the
-- "I'm 18 or older" consent checkbox. That confirmation sets users.age_verified, the
-- boolean the city-opening count reads. A provider ID check (Didit) is no longer part
-- of signup; it is an overlay that unlocks explicit photos, the health card, the
-- verified-humans filter and ambassador activation. Those gates need their own fact,
-- so this migration adds it:
--
--   users.id_verified — true only when a Didit check has approved the member. Backfilled
--   from the gate of record (auth app_metadata): every member the provider check ever
--   passed carries age_method 'face' or 'id' there (verified against production data
--   Dec 30, 2026: all 12 age-verified members carry a method; the age_check_status
--   label is only the latest session's state and is NOT used, it already disagrees).
--
--   users.safety_hold_prev_id_verified — the protective hold's snapshot of the new
--   fact, mirroring safety_hold_prev_age_verified (051), restored on release.
--
-- The two SQL surfaces that expose a "verified" flag switch to the ID fact with the
-- identical one-expression change 068 made for age_verified: nearby_users (the map
-- payload's verified flag, which the verified-only filter reads) and
-- refresh_taste_profile (the Pra Voce taste trait 'verified:yes', mirrored weight for
-- weight by lib/suggestions/server.ts). Bodies are otherwise byte-identical to the
-- live definitions.

alter table public.users
  add column if not exists id_verified boolean not null default false;

alter table public.users
  add column if not exists safety_hold_prev_id_verified boolean;

comment on column public.users.id_verified is
  'True only when a provider ID check (Didit) approved this member. Gates explicit photos, the health card, the verified-humans filter and ambassador activation. The 18+ gate itself is age_verified, set by the member''s own confirmation at signup (077).';

update public.users u
set id_verified = true
from auth.users a
where a.id = u.id
  and coalesce((a.raw_app_meta_data ->> 'age_verified')::boolean, false)
  and (a.raw_app_meta_data ->> 'age_method') in ('face', 'id')
  and u.id_verified is distinct from true;

create or replace function public.nearby_users(
  user_lat double precision,
  user_lon double precision,
  radius_m integer,
  requester_id uuid,
  limit_count integer default 200
)
returns table(
  id uuid,
  handle text,
  lat double precision,
  lon double precision,
  distance_m double precision,
  intent text,
  intent_ends_at timestamp with time zone,
  photo_blur_key text,
  verified boolean,
  plan text,
  presence_at timestamp with time zone
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    u.id,
    u.handle,
    st_y(l.public_geo::geometry),
    st_x(l.public_geo::geometry),
    st_distance(l.public_geo, st_point(user_lon, user_lat)::geography),
    s.intent::text,
    s.ends_at,
    p.blur_key,
    (u.id_verified is true),
    u.plan::text,
    l.presence_at
  from public.locations l
  join public.users u on u.id = l.user_id
  left join public.statuses s on s.user_id = u.id and s.ends_at > now()
  left join public.photos p on p.user_id = u.id and p.slot = 0
  where st_dwithin(l.public_geo, st_point(user_lon, user_lat)::geography, radius_m)
    and u.id <> requester_id
    and u.deleted_at is null
    and (u.mod_step is null or u.mod_step not in ('suspended', 'removed'))
    and u.visibility <> 'hidden'
    -- Coordinate freshness/retention remains independent of presence heartbeats.
    and l.updated_at > now() - interval '24 hours'
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = requester_id and b.blocked_id = u.id)
         or (b.blocker_id = u.id and b.blocked_id = requester_id)
    )
  order by (s.intent is not null) desc, 5 asc
  limit limit_count
$function$;

create or replace function public.refresh_taste_profile(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_cutoff timestamptz := now() - interval '90 days';
  v_traits jsonb := '{}'::jsonb;
  v_passes jsonb := '{}'::jsonb;
  v_signals integer := 0;
  v_age_min integer := null;
  v_age_max integer := null;
  r record;
  k text;
begin
  if exists (
    select 1 from public.taste_profiles
    where user_id = p_user_id and suggestions_enabled = false
  ) then
    return;
  end if;

  -- Declared age range from the member's newest active saved filter.
  select (filter_config ->> 'ageMin')::integer, (filter_config ->> 'ageMax')::integer
    into v_age_min, v_age_max
    from public.saved_filters
   where user_id = p_user_id and is_active = true
   order by created_at desc
   limit 1;

  -- Positive signals per target, with the spec weights. The trait keys match
  -- lib/suggestions/score.ts exactly: gender, identity, interest and position
  -- carry the profile's own stored values, plus the age band, the height
  -- band, the verified mark and the photo mark. Ethnicity and health are
  -- never traits.
  for r in
    with per_target as (
      select i.to_id as target_id, 4 as w
        from public.interests i
       where i.from_id = p_user_id and i.created_at >= v_cutoff
      union all
      select i.to_id, 6
        from public.interests i
        join public.interests back
          on back.from_id = i.to_id and back.to_id = i.from_id
       where i.from_id = p_user_id and i.created_at >= v_cutoff
      union all
      select pv.viewee_id, 1
        from public.profile_views pv
       where pv.viewer_id = p_user_id and pv.viewed_at >= v_cutoff
      union all
      select te.target_id, 5
        from (select distinct target_id from public.taste_events
               where user_id = p_user_id and kind = 'chat' and at >= v_cutoff) te
      union all
      select te.target_id, 2
        from (select target_id from public.taste_events
               where user_id = p_user_id and kind = 'open' and at >= v_cutoff
               group by target_id having count(*) >= 2) te
    ),
    weighted as (
      select target_id, sum(w) as w from per_target group by target_id
    )
    select u.gender, u.orientation, u.communities, u.position_marks, u.into_interests, u.height_in,
           u.birth_date, u.id_verified, w.w,
           exists (select 1 from public.photos ph where ph.user_id = u.id) as has_photo,
           (select s.intent from public.statuses s
             where s.user_id = u.id and s.ends_at > now()
             order by s.ends_at desc limit 1) as intent
      from weighted w
      join public.users u on u.id = w.target_id
  loop
    v_signals := v_signals + 1;
    for k in
      select 'gender:' || lower(x) from unnest(coalesce(r.gender, '{}')) as x
      union all
      select 'identity:' || lower(x) from unnest(coalesce(r.orientation, '{}')) as x
      union all
      select 'interest:' || lower(x) from unnest(coalesce(r.communities, '{}')) as x
      union all
      select 'interest:' || lower(x) from unnest(coalesce(r.into_interests, '{}')) as x
      union all
      select 'position:' || lower(x) from unnest(coalesce(r.position_marks, '{}')) as x
      union all
      select 'intent:' || r.intent where r.intent is not null
      union all
      select 'age:' ||
        case
          when date_part('year', age(r.birth_date)) < 25 then '18-24'
          when date_part('year', age(r.birth_date)) < 35 then '25-34'
          when date_part('year', age(r.birth_date)) < 45 then '35-44'
          when date_part('year', age(r.birth_date)) < 55 then '45-54'
          else '55+'
        end
        where r.birth_date is not null
      union all
      select 'height:' ||
        case
          when r.height_in < 68 then 'under-68'
          when r.height_in < 72 then '68-71'
          else '72-plus'
        end
        where r.height_in is not null
      union all
      select 'verified:yes' where r.id_verified is true
      union all
      select 'photo:yes' where r.has_photo
    loop
      v_traits := jsonb_set(v_traits, array[k],
        to_jsonb(coalesce((v_traits ->> k)::numeric, 0) + r.w), true);
    end loop;
  end loop;

  -- Declared preferences from the newest active saved filter count 4 per
  -- selected trait, the base the behaviour refines and never erases.
  for k in
    select 'position:' || replace(lower(x), ' ', '_')
      from public.saved_filters sf,
           jsonb_array_elements_text(coalesce(sf.filter_config -> 'position', '[]'::jsonb)) as x
     where sf.user_id = p_user_id and sf.is_active = true
       and sf.created_at = (select max(created_at) from public.saved_filters
                             where user_id = p_user_id and is_active = true)
    union all
    select 'identity:' || lower(x)
      from public.saved_filters sf,
           jsonb_array_elements_text(coalesce(sf.filter_config -> 'orientation', '[]'::jsonb)) as x
     where sf.user_id = p_user_id and sf.is_active = true
       and sf.created_at = (select max(created_at) from public.saved_filters
                             where user_id = p_user_id and is_active = true)
    union all
    select 'interest:' || lower(x)
      from public.saved_filters sf,
           jsonb_array_elements_text(coalesce(sf.filter_config -> 'into', '[]'::jsonb)) as x
     where sf.user_id = p_user_id and sf.is_active = true
       and sf.created_at = (select max(created_at) from public.saved_filters
                             where user_id = p_user_id and is_active = true)
    union all
    select 'interest:' || lower(x)
      from public.saved_filters sf,
           jsonb_array_elements_text(coalesce(sf.filter_config -> 'body', '[]'::jsonb)) as x
     where sf.user_id = p_user_id and sf.is_active = true
       and sf.created_at = (select max(created_at) from public.saved_filters
                             where user_id = p_user_id and is_active = true)
    union all
    select 'interest:' || lower(x)
      from public.saved_filters sf,
           jsonb_array_elements_text(coalesce(sf.filter_config -> 'looking', '[]'::jsonb)) as x
     where sf.user_id = p_user_id and sf.is_active = true
       and sf.created_at = (select max(created_at) from public.saved_filters
                             where user_id = p_user_id and is_active = true)
  loop
    v_traits := jsonb_set(v_traits, array[k],
      to_jsonb(coalesce((v_traits ->> k)::numeric, 0) + 4), true);
  end loop;

  -- Passes: impressions the member never followed with a view, an interest
  -- or a chat towards that target count minus 1 each, down to minus 5.
  for r in
    select si.target_id,
           greatest(-5, -count(*)) as p
      from public.suggestion_impressions si
     where si.viewer_id = p_user_id and si.shown_at >= v_cutoff
       and not exists (select 1 from public.interests i
                        where i.from_id = p_user_id and i.to_id = si.target_id
                          and i.created_at >= si.shown_at)
       and not exists (select 1 from public.profile_views pv
                        where pv.viewer_id = p_user_id and pv.viewee_id = si.target_id
                          and pv.viewed_at >= si.shown_at)
       and not exists (select 1 from public.taste_events te
                        where te.user_id = p_user_id and te.target_id = si.target_id
                          and te.kind = 'chat' and te.at >= si.shown_at)
     group by si.target_id
  loop
    v_passes := jsonb_set(v_passes, array[r.target_id::text], to_jsonb(r.p), true);
  end loop;

  insert into public.taste_profiles
    (user_id, traits, passes, declared_age_min, declared_age_max, signal_count, updated_at)
  values
    (p_user_id, v_traits, v_passes, v_age_min, v_age_max, v_signals, now())
  on conflict (user_id) do update
    set traits = excluded.traits,
        passes = excluded.passes,
        declared_age_min = excluded.declared_age_min,
        declared_age_max = excluded.declared_age_max,
        signal_count = excluded.signal_count,
        updated_at = excluded.updated_at;
end;
$$;
