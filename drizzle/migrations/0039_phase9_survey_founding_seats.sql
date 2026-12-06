-- Phase 9: survey responses and founding memberships (approved by Omar).
create table public.survey_responses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  path text not null check (path in ('m','u')),
  answers jsonb not null,
  name text check (char_length(name) <= 60),
  utm jsonb,
  duration_s int,
  client_id text
);
create index survey_responses_created_at_idx on public.survey_responses (created_at desc);

grant insert on public.survey_responses to anon, authenticated;
grant select on public.survey_responses to authenticated;
grant all on public.survey_responses to service_role;

alter table public.survey_responses enable row level security;

create policy "Anyone can submit a survey response"
on public.survey_responses for insert to anon, authenticated
with check (
  jsonb_typeof(answers) = 'object'
  and pg_column_size(answers) <= 20000
  and (utm is null or (jsonb_typeof(utm) = 'object' and pg_column_size(utm) <= 2000))
  and (duration_s is null or duration_s between 0 and 86400)
  and (client_id is null or char_length(client_id) <= 64)
  and created_at between now() - interval '10 minutes' and now() + interval '10 minutes'
);

create policy "Admins can read survey responses"
on public.survey_responses for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

create table public.founding_seats (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  seat_no int unique,
  response_id uuid references public.survey_responses(id),
  consent_contact_at timestamptz not null,
  utm jsonb
);
create index founding_seats_response_id_idx on public.founding_seats (response_id);

grant select on public.founding_seats to authenticated;
grant all on public.founding_seats to service_role;

alter table public.founding_seats enable row level security;

create policy "Members read their own seat, admins read all"
on public.founding_seats for select to authenticated
using (
  user_id = (select auth.uid())
  or (select public.has_role((select auth.uid()), 'admin'::public.app_role))
);

create or replace function public.reserve_seat(response_id uuid default null, utm jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  _uid uuid := auth.uid();
  _seat public.founding_seats;
  _resp uuid;
  _next int;
  _utm jsonb;
begin
  if _uid is null then
    raise exception 'Sign in to reserve a membership' using errcode = '28000';
  end if;

  -- Founding memberships are for customer accounts only.
  if public.has_role(_uid, 'vendor'::public.app_role) or public.has_role(_uid, 'admin'::public.app_role) then
    return jsonb_build_object('status', 'ineligible');
  end if;

  -- One reservation at a time, so two people never get the same number.
  perform pg_advisory_xact_lock(hashtext('public.founding_seats'));

  -- Link the survey response kept on the device, unless another member already claimed it.
  if reserve_seat.response_id is not null then
    select r.id into _resp
    from public.survey_responses r
    where r.id = reserve_seat.response_id
      and not exists (
        select 1 from public.founding_seats s
        where s.response_id = r.id and s.user_id <> _uid
      );
  end if;

  select * into _seat from public.founding_seats where user_id = _uid;
  if _seat.id is not null then
    if _seat.response_id is null and _resp is not null then
      update public.founding_seats set response_id = _resp where id = _seat.id;
    end if;
    return jsonb_build_object(
      'status', case when _seat.seat_no is null then 'waitlist' else 'reserved' end,
      'seat_no', _seat.seat_no
    );
  end if;

  select coalesce(max(seat_no), 0) + 1 into _next from public.founding_seats;
  if _next > 1000 then
    _next := null;
  end if;

  if reserve_seat.utm is not null and jsonb_typeof(reserve_seat.utm) = 'object'
     and pg_column_size(reserve_seat.utm) <= 2000 then
    _utm := reserve_seat.utm;
  end if;

  insert into public.founding_seats (user_id, seat_no, response_id, consent_contact_at, utm)
  values (_uid, _next, _resp, now(), _utm);

  return jsonb_build_object(
    'status', case when _next is null then 'waitlist' else 'reserved' end,
    'seat_no', _next
  );
end;
$$;

revoke execute on function public.reserve_seat(uuid, jsonb) from public, anon;
grant execute on function public.reserve_seat(uuid, jsonb) to authenticated, service_role;

create or replace function public.seats_left()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select greatest(0, 1000 - coalesce((select max(seat_no) from public.founding_seats), 0))::integer
$$;

revoke execute on function public.seats_left() from public;
grant execute on function public.seats_left() to anon, authenticated, service_role;