-- The project's default privileges gave anon and authenticated every privilege on the new tables.
-- Row-level security already blocked them; this removes the unused privileges as well.
revoke all on public.survey_responses from anon, authenticated;
grant insert on public.survey_responses to anon, authenticated;
grant select on public.survey_responses to authenticated;

revoke all on public.founding_seats from anon, authenticated;
grant select on public.founding_seats to authenticated;