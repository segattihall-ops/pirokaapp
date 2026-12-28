-- 075 · "Pra você" suggestions v1 (Dec 28, 2026).
--
-- Maninho approved the v1 spec on Dec 28, 2026 (piroka-finish/SPEC-PRA-VOCE-V1.md):
-- while a member is logged in, πroka learns from what the member does inside the
-- app and suggests profiles that fit the member's taste, instead of only showing
-- whoever is near. Anonymous sessions learn nothing and get no suggestions.
--
-- This migration adds the two tables the feature stands on:
--
--   taste_profiles        one aggregate row per member. It stores trait weights
--                         (what the member's behaviour points at), a per target
--                         pass count (shown and passed, again and again), the
--                         declared age range from the member's saved filters,
--                         and the member's own on and off switch. It never
--                         stores raw history: the aggregate is rebuilt from the
--                         last 90 days of signals and the raw signals keep
--                         their own lifetimes in their own tables.
--   suggestion_impressions  one row per profile shown to a member inside the
--                         "Pra você" section. The pass signal and the success
--                         measurement both read from here.
--
-- Signals (spec weights, 90 day window): a chat start counts 5, an interest
-- sent counts 4, a reciprocated interest adds 6, opening the same profile
-- again counts 2, opening a profile counts 1, and each impression that the
-- member passed on counts minus 1 down to minus 5 per target. Chat starts and
-- profile opens are read from taste_events, the app's own signal log written
-- by the chat start and profile routes; interests and profile views are read
-- from their own tables. Declared preferences come from the member's active
-- saved filters and count 4 per selected trait, with the declared age range
-- stored on the row. Ethnicity and health are never traits, the same rule the
-- older taste module already follows.
--
-- Both tables are service role only, the pattern of 042, 045 and 065: RLS is
-- enabled with no policy and every client grant is revoked, so only the server
-- APIs ever read or write them. Deleting the member deletes both rows with
-- the account, through the cascade on every user reference.

create table if not exists public.taste_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  traits jsonb not null default '{}'::jsonb,
  passes jsonb not null default '{}'::jsonb,
  declared_age_min integer,
  declared_age_max integer,
  signal_count integer not null default 0,
  suggestions_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.suggestion_impressions (
  id bigint generated always as identity primary key,
  viewer_id uuid not null references public.users(id) on delete cascade,
  target_id uuid not null references public.users(id) on delete cascade,
  shown_at timestamptz not null default now(),
  section text not null default 'pra_voce',
  check (viewer_id <> target_id)
);

create index if not exists idx_suggestion_impressions_viewer_shown
  on public.suggestion_impressions (viewer_id, shown_at desc);
create index if not exists idx_suggestion_impressions_viewer_target
  on public.suggestion_impressions (viewer_id, target_id);

alter table public.taste_profiles enable row level security;
alter table public.suggestion_impressions enable row level security;
revoke all on public.taste_profiles from anon, authenticated;
revoke all on public.suggestion_impressions from anon, authenticated;
grant select, insert, update, delete on public.taste_profiles to service_role;
grant select, insert, update, delete on public.suggestion_impressions to service_role;
grant usage, select on sequence public.suggestion_impressions_id_seq to service_role;

-- The rebuild. One member per call, so the scheduled sweep, a settings change
-- and a manual run all execute the identical statement. A member who turned
-- suggestions off keeps the switch and the stored row, and the rebuild leaves
-- the row untouched: while the switch is off, nothing new is learned.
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
      select i.from_id, 6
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
           u.birth_date, u.age_verified, w.w,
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
      select 'verified:yes' where r.age_verified is true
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

revoke all on function public.refresh_taste_profile(uuid) from public;
revoke all on function public.refresh_taste_profile(uuid) from anon, authenticated;
grant execute on function public.refresh_taste_profile(uuid) to service_role;

-- The sweep: every member with any signal in the window gets a fresh
-- aggregate once an hour. Members with no row yet are created by the same
-- call, and members who switched suggestions off are skipped inside the
-- rebuild itself.
create or replace function public.refresh_all_taste_profiles()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_user uuid;
  v_count integer := 0;
begin
  for v_user in
    select user_id from (
      select from_id as user_id from public.interests
       where created_at >= now() - interval '90 days'
      union
      select viewer_id from public.profile_views
       where viewed_at >= now() - interval '90 days'
      union
      select user_id from public.taste_events
       where at >= now() - interval '90 days'
      union
      select viewer_id from public.suggestion_impressions
       where shown_at >= now() - interval '90 days'
      union
      select user_id from public.taste_profiles
    ) s
  loop
    perform public.refresh_taste_profile(v_user);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.refresh_all_taste_profiles() from public;
revoke all on function public.refresh_all_taste_profiles() from anon, authenticated;
grant execute on function public.refresh_all_taste_profiles() to service_role;

-- Hourly, the cadence the location purge pattern in 072 established for
-- database side sweeps. Idempotent: reapplying replaces the schedule
-- instead of stacking a second job under the same name.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'piroka-taste-refresh-hourly') then
    perform cron.unschedule('piroka-taste-refresh-hourly');
  end if;
  perform cron.schedule(
    'piroka-taste-refresh-hourly',
    '17 * * * *',
    'select public.refresh_all_taste_profiles();'
  );
end;
$$;
