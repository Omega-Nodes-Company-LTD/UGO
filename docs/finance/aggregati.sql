-- Aggregati per `ugo cost-report --aggregati` (UGOMKT-7).
--
-- SOLA LETTURA: un solo SELECT, nessuna scrittura. Si esegue sul database dell'istanza vera con la
-- connessione dell'OWNER (la stessa dei backup): sotto `ugo_app` la sicurezza per riga nasconde le
-- altre case e il file direbbe «non misurato».
--
-- Esce UN solo JSON. Dentro: mesi, modelli, costi e giorni. NON ci sono id veri (le creature e le case
-- diventano g1, g2, … e a1, a2, …), né nomi, né messaggi, né contenuti di nessun genere.
--
--   PGOPTIONS='-c default_transaction_read_only=on' \
--     psql -U <owner> -d <database> -q -At -f aggregati.sql > aggregati.json
--
-- Poi, dalla radice del repo:
--   pnpm --filter soul ugo cost-report --reale --aggregati aggregati.json > docs/finance/numbers.json
--
-- Quanti mesi: cambia il numero qui sotto (da 1 a 24). Il giorno «oggi» è quello del database.
with params as (select 6::int as mesi),
win as (
  select mesi,
         (date_trunc('month', current_date) - make_interval(months => mesi - 1))::date as from_date,
         current_date as today
  from params
),
gk as (
  select gosino_id, 'g' || dense_rank() over (order by gosino_id) as k
  from (select distinct l.gosino_id from budget_ledger l, win where l.date >= win.from_date) d
),
ak as (select id, 'a' || dense_rank() over (order by id) as k from accounts),
rows_q as (
  select l.gosino_id, substr(l.date::text, 1, 7) as month, l.model, sum(l.cost_usd)::float8 as cost
  from budget_ledger l, win
  where l.date >= win.from_date
  group by 1, 2, 3
),
days_q as (
  select l.account_id, l.date, sum(l.cost_usd)::float8 as cost
  from budget_ledger l, win
  where l.date >= win.from_date
  group by 1, 2
)
select json_build_object(
  'today', (select to_char(today, 'YYYY-MM-DD') from win),
  'months', (select mesi from win),
  'rows', coalesce(
    (select json_agg(
       json_build_object('gosinoId', gk.k, 'month', r.month, 'model', r.model, 'costUsd', r.cost)
       order by gk.k, r.month, r.model)
     from rows_q r join gk on gk.gosino_id = r.gosino_id),
    '[]'::json),
  'days', coalesce(
    (select json_agg(
       json_build_object('accountId', ak.k, 'date', to_char(d.date, 'YYYY-MM-DD'), 'costUsd', d.cost)
       order by ak.k, d.date)
     from days_q d join ak on ak.id = d.account_id),
    '[]'::json),
  'caps', coalesce(
    (select json_agg(
       json_build_object('accountId', ak.k, 'dailyBudgetUsd', a.daily_budget_usd::float8)
       order by ak.k)
     from accounts a join ak on ak.id = a.id),
    '[]'::json),
  -- abbonamento (una configurazione, non un pagamento), budget del mese e avvisi di ogni casa.
  -- Niente id veri e niente etichetta del piano (è testo libero): solo stato, numeri e scelte.
  'houseConfigs', coalesce(
    (select json_agg(
       json_build_object(
         'accountId', ak.k,
         'subscriptionStatus', a.subscription_status,
         'monthlyBudgetUsd', a.monthly_budget_usd::float8,
         'warningEnabled', a.warning_enabled,
         'warningScope', a.warning_scope,
         'warningDays', a.warning_days,
         -- ADR-135: solo il PREZZO del piano (IVA esclusa), mai il suo codice né l'etichetta
         'planPriceEur', pl.monthly_price_eur::float8)
       order by ak.k)
     from accounts a
     join ak on ak.id = a.id
     left join subscription_plans pl on pl.code = a.subscription_plan),
    '[]'::json),
  -- ADR-135: la storia dei tassi euro/dollaro (serve a convertire ogni giorno con il tasso in vigore quel giorno)
  'rates', coalesce(
    (select json_agg(
       json_build_object(
         'eurPerUsd', r.eur_per_usd::float8,
         'rateDate', to_char(r.rate_date, 'YYYY-MM-DD'),
         'source', r.source)
       order by r.rate_date, r.fetched_at)
     from exchange_rates r),
    '[]'::json),
  -- ADR-136: le ricevute REGISTRATE dall'operatore, per casa anonima, mese e tipo. MAI il riferimento del documento,
  -- MAI il giorno esatto: solo il totale del mese.
  'receipts', coalesce(
    (select json_agg(
       json_build_object(
         'accountId', ak.k,
         'periodMonth', q.period_month,
         'kind', q.kind,
         'amountEur', q.total)
       order by ak.k, q.period_month, q.kind)
     from (
       select account_id, period_month, kind, sum(amount_eur)::float8 as total
       from subscription_receipts, win
       where period_month >= to_char(win.from_date, 'YYYY-MM') and account_id is not null
       group by 1, 2, 3
     ) q
     join ak on ak.id = q.account_id),
    '[]'::json),
  'houses', (select count(*) from accounts),
  'connectionIsOwner', (
    current_user = (select tableowner from pg_tables where schemaname = 'public' and tablename = 'budget_ledger')
    or coalesce((select rolsuper from pg_roles where rolname = current_user), false)
  )
) as aggregati;
