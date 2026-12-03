# ADR-133 — L'abbonamento è una configurazione, e il budget del mese avvisa soltanto

**Stato**: Accettata (UGOMKT-7).

## Contesto

L'avviso «un abbonato pagante va in fame» non aveva un abbonato: nel progetto non esistevano abbonamenti,
prezzi, cambio né un tetto mensile; solo il tetto **giornaliero** (`accounts.daily_budget_usd`), che
blocca le chiamate. Serviva decidere chi è un abbonato, a chi vale l'avviso, la soglia, e cosa fare di
prezzo e margine.

## Decisione

1. `accounts.subscription_status` (`none | trial | active | suspended | cancelled`, default `none`) è
   **configurazione amministrativa, non la prova di un pagamento**. Nessun pagamento, fattura o addebito
   è implementato. Non si deduce da uso o costo ed è indipendente dal budget. Lo cambia **solo
   l'operatore** (`PUT /v1/account/subscription`); l'amministratore di una casa lo legge soltanto.
   `subscription_plan` è un'etichetta libera, senza una gestione dei piani.
2. `accounts.monthly_budget_usd` (null = nessuno) è un budget **mensile esplicito** che **avvisa soltanto**.
   Il tetto giornaliero resta l'unico che ferma le chiamate.
3. Avvisi: `warning_enabled` (null = acceso), `warning_scope` (`all_installations` default,
   `active_subscriptions`), `warning_days` (null = `UGO_CAP_ALERT_DAYS`, **3**). Per casa; null = «non
   deciso qui».
4. Lo stato del budget è `none | healthy | projected | exhausted`, con una **stima lineare** (non una
   garanzia), residuo anche negativo, e nessuna stima senza spesa.
5. **Prezzo, cambio e margine restano non configurati.** Nessun margine o ricavo si calcola o si mostra.

## Motivazione

Un budget mensile derivato dal tetto giornaliero non potrebbe mai esaurirsi (il giornaliero blocca prima),
quindi l'avviso non scatterebbe mai: serve un valore proprio. Lo stato dell'abbonamento è dell'operatore
perché, senza un pagamento a verificarlo, un cliente potrebbe altrimenti mettersi `active` da solo.

## Alternative scartate

- Budget mensile = tetto giornaliero × giorni: inesauribile, avviso muto.
- Impostazioni solo da variabili d'ambiente: non modificabili dal pannello, servirebbe un riavvio.
- Dedurre l'abbonamento dall'uso: confonde un fatto commerciale con una misura tecnica.
- Un sistema di pagamenti e piani in questa PR: fuori ambito.

## Conseguenze

Migrazione additiva `0063`; nessuna casa esistente cambia di significato. Il CFO conta le case per stato
ma non calcola ricavi. Quando prezzo e cambio esisteranno, il margine si aggiunge senza toccare queste
colonne.
