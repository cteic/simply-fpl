-- notification_prefs and league_rank_alert_subs had "for all" owner policies, so a signed-in
-- user could insert, update and delete their own rows through PostgREST. That skipped the Pro
-- check and the input validation in the /api/notifications routes, which write with the
-- service_role client. Owners keep read access; every write now goes through those routes.

drop policy if exists "notification_prefs readable and writable by owner"
  on public.notification_prefs;

create policy "notification_prefs readable by owner"
  on public.notification_prefs for select
  using (auth.uid() = user_id);

drop policy if exists "league_rank_alert_subs owner rw"
  on public.league_rank_alert_subs;

create policy "league_rank_alert_subs readable by owner"
  on public.league_rank_alert_subs for select
  using (auth.uid() = user_id);
