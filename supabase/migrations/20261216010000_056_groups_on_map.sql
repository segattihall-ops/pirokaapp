-- Groups on the map: a privacy-safe nearby-groups RPC that returns a fuzzed public point.
--
-- Exact group geometry stays server-side (018). The public point is a deterministic offset of
-- the true point in the same 250-800 m annulus lib/geo/fuzz.ts guarantees for people: bearing
-- and distance derive from md5(group id), so the point is stable per group and can never be
-- averaged back onto the true location by repeated reads.

create or replace function public.nearby_groups_map(
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision default 50,
  p_limit integer default 100
)
returns table (
  id uuid,
  name text,
  photo text,
  members_count integer,
  location_name text,
  lat double precision,
  lng double precision,
  distance_km double precision
)
language sql
stable
security definer
set search_path = public
as $$
  with origin as (
    select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as point
  ),
  fuzzed as (
    select
      g.id,
      g.name,
      g.photo,
      coalesce(g.members_count, 0) as members_count,
      g.location_name,
      g.location::geography as geo,
      -- md5(id) bytes 0-3 -> bearing in [0, 2pi); bytes 4-7 -> u in [0,1) for the annulus draw.
      (('x' || substr(md5(g.id::text), 1, 8))::bit(32)::bigint::double precision / 4294967296.0) * 2 * pi() as bearing,
      sqrt(
        (('x' || substr(md5(g.id::text), 9, 8))::bit(32)::bigint::double precision / 4294967296.0)
          * (800.0 * 800.0 - 250.0 * 250.0)
        + 250.0 * 250.0
      ) as dist_m
    from public.groups g
  )
  select
    f.id,
    f.name,
    f.photo,
    f.members_count,
    f.location_name,
    st_y(st_project(f.geo, f.dist_m, f.bearing)::geometry) as lat,
    st_x(st_project(f.geo, f.dist_m, f.bearing)::geometry) as lng,
    round((st_distance(f.geo, origin.point) / 1000.0)::numeric, 1)::double precision as distance_km
  from fuzzed f
  cross join origin
  where st_dwithin(
    f.geo,
    origin.point,
    greatest(1.0, least(coalesce(p_radius_km, 50.0), 500.0)) * 1000.0
  )
  order by st_distance(f.geo, origin.point) asc, f.members_count desc
  limit greatest(1, least(coalesce(p_limit, 100), 200));
$$;

revoke all on function public.nearby_groups_map(double precision, double precision, double precision, integer)
  from public, anon, authenticated;
grant execute on function public.nearby_groups_map(double precision, double precision, double precision, integer)
  to service_role;
