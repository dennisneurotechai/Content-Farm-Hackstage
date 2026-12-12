-- Categoriile radarului viral (Cristian, 12 dec 23:45): settings.trend_categories (JSON, forma în docs/14-editing-clipping.md)
-- e definiția unică: radarul (worker/src/trend-categories.ts) caută doar în categoriile bifate, pagina Trenduri le bifează.
-- Echipa (utilizatorii logați) poate schimba doar cheia asta; restul setărilor rămân doar de citit din interfață.
drop policy if exists team_write_trend_categories on settings;
create policy team_write_trend_categories on settings for update to authenticated
  using (key = 'trend_categories') with check (key = 'trend_categories');
