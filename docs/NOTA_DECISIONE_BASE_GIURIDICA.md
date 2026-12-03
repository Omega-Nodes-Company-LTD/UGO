---
title: "Nota di decisione: base giuridica, chi risponde, legge e foro"
description: "UGOMKT-11: tre decisioni del proprietario che riducono le domande al revisore legale (volto, titolare per l'UE, legge e foro). Preparata da chi non è avvocato: non sostituisce la revisione."
version: "0.4.0"
last_updated: "2026-11-30"
author: "Senior Principal Engineer & Privacy Officer"
---

# Nota di decisione: base giuridica, chi risponde, legge e foro

**Cos'è.** Tre decisioni che spettano al proprietario e che, prese **prima** del revisore, gli
lasciano domande più piccole. **Non è un parere legale**: chi la scrive non è un avvocato, e ogni
articolo citato è scritto **a memoria** (`[NON VERIFICATO]`) finché il revisore non lo conferma.
Si appoggia a `PARERE_PRELIMINARE_PRIMO_INCONTRO.md` (B1, B2, C7) e non lo sostituisce.

**Fatti dati dal proprietario il 2026-11-30**

- `[CONFERMATO]` Titolare e fornitore sono la stessa società: OMEGA NODES COMPANY LIMITED (Kampala).
- `[CONFERMATO]` Omega Nodes Italia è una **ditta individuale**, «sorella» della società ugandese.
  Né una sede secondaria né una S.r.l.: una ditta individuale **non ha personalità giuridica
  separata dal suo titolare** `[NON VERIFICATO]`, quindi il soggetto che risponde è la **persona
  fisica**.
- `[CONFERMATO]` Il titolare della ditta italiana è anche **amministratore (director)** della società
  ugandese.
- `[CONFERMATO]` È **la stessa persona** che in questa nota e nel progetto è «il proprietario»:
  chi decide le tre decisioni qui sotto è anche chi ne porterebbe il rischio personale.
  `[NON SO]` se sia anche **socio o proprietario** della società ugandese (la risposta ricevuta dice
  «lo stesso proprietario»; la leggo come riferita al ruolo nel progetto, non lo do per assodato
  per le quote). Conta per la responsabilità personale.
- `[CONFERMATO]` I cinque partecipanti: **3 in Italia, 2 in Uganda**.

## 1. Chi risponde verso le persone dell'UE

**Il problema** `[NON VERIFICATO]`: un titolare fuori dall'UE che offre il servizio a persone
nell'UE rientra nel GDPR (art. 3.2) e, di norma, deve nominare un **rappresentante nell'Unione**
(art. 27); l'accesso ai dati UE dall'Uganda è un **trasferimento verso Paese terzo** (capo V), che
ha bisogno di una base (clausole contrattuali standard o altro).

| | A. Resta la società ugandese | B. Omega Nodes Italia è titolare per l'UE |
|---|---|---|
| Cosa serve | Un rappresentante UE (meglio un servizio esterno) + una base per il trasferimento | Il contratto con gli utenti UE e il titolare del trattamento passano alla ditta |
| Chi risponde | La società ugandese (patrimonio limitato alla società) | **Una persona fisica, con il proprio patrimonio** `[NON VERIFICATO]`: sanzioni GDPR e risarcimenti per un trattamento che include biometria |
| Trasferimento verso l'Uganda | Resta (accesso dall'Uganda ai dati UE) | **Resta comunque**: la società ugandese ospita e gestisce i dati per conto della ditta |
| Indirizzo, legge, foro | Ancora da sistemare (decisione 3) | Si semplificano: sede italiana, legge e tribunali italiani |
| Costo | Basso | Alto in rischio personale, non in denaro |

**Raccomandazione** `[PROPOSTA]`, **cambiata rispetto alla bozza**: **A**. Passare il titolare a una
ditta individuale sposta il rischio di un trattamento biometrico dal patrimonio di una società a
quello di una persona, e **non elimina** il trasferimento verso l'Uganda. **B** ha senso solo se il
proprietario accetta quel rischio **sapendolo** e il revisore lo conferma; non è una scelta che si
fa per comodità di indirizzo.

> **DECISIONE DEL PROPRIETARIO, 2026-11-30:** titolare resta la società ugandese (opzione A) e il
> **rappresentante nell'UE è il titolare della ditta Omega Nodes Italia** (la stessa persona del
> proprietario), non un servizio esterno. **Contro la mia raccomandazione**, che era un servizio
> esterno: la decisione è sua e la registro. Resta `[DA CONFERMARE DAL REVISORE]`, vedi sotto.
>
> **Cosa significa, detto chiaramente** `[NON VERIFICATO]`: chi fa da rappresentante (art. 27) può
> essere destinatario di azioni di controllo e di esecuzione al posto del titolare. La stessa
> persona è così **amministratore del titolare *e* suo rappresentante nell'UE**, con la propria
> ditta (e quindi il proprio patrimonio) nel mezzo. Le linee guida europee sul rappresentante, per
> quanto ricordo, escludono incompatibilità con il DPO e con il responsabile esterno del
> trattamento; **non so** se l'amministratore del titolare sia un conflitto. Se il revisore dice di sì,
> la via di ritorno è il servizio esterno, senza altre modifiche.
>
> **Cosa serve perché la decisione regga** `[NON VERIFICATO]`:
> 1. **Un mandato scritto** della società ugandese alla ditta (art. 27.4), con i compiti di
>    interlocutore per interessati e autorità.
> 2. **I dati del rappresentante nell'informativa** (nome, indirizzo in Italia, email): oggi la pagina
>    non lo nomina, e senza non è pubblicabile. **Non l'ho scritto**: mi mancano ragione sociale,
>    indirizzo e email della ditta, e il mandato non esiste ancora.
> 3. Che l'indirizzo sia **in uno Stato UE dove stanno gli interessati** (l'Italia va bene).
> 4. Che la persona sappia **cosa si assume**: il parere del revisore su cosa rischia, come
>    amministratore e come rappresentante, prima di firmare il mandato.

**Cosa cambia che il titolare della ditta sia amministratore della società ugandese** `[NON VERIFICATO]`:

- **Non toglie il rischio personale di A:** per le sanzioni GDPR il destinatario è di norma la
  società, ma l'amministratore può rispondere di suo secondo il diritto nazionale (in Italia ci sono
  norme penali sul trattamento illecito, nel Codice privacy; per la legge ugandese **non so**).
  Chiedere al revisore **cosa rischia lui** come amministratore, a prescindere dalla ditta.
- **Per B non cambia il quadro, lo peggiora:** la stessa persona starebbe da entrambe le parti del
  contratto di trattamento e del trasferimento (clausole standard o simili). Va comunque scritto, e
  un accordo tra due soggetti controllati dalla stessa persona è il primo che un'autorità guarda con
  sospetto di formalità.
- **Per il rappresentante UE:** vedi la decisione del proprietario sopra. Un amministratore del
  titolare che fa da rappresentante tramite la propria ditta è un caso su cui il revisore deve
  dire se c'è conflitto; in dubbio, il servizio esterno.
- **Spiega «sorella»:** il legame è la persona, non un gruppo societario. Non esiste quindi una
  società italiana con un patrimonio proprio a cui spostare il rischio.

## 2. Il volto di chi passa: il consenso prima dell'impronta

**Il problema** `[CODICE]` `[NON VERIFICATO]`: ADR-057 tiene per 30 giorni l'impronta cifrata di un
volto sconosciuto, senza che la persona abbia fatto o detto nulla; l'ADR stesso la chiama dato
biometrico di chi non ha acconsentito. La base realistica è il **consenso esplicito** (art. 9) e
l'«uso domestico» non ci copre perché i dati stanno sul nostro server.

**Decisione** `[PROPOSTA]`: **l'impronta si crea solo dopo un «sì» esplicito della persona a UGO**.
Per chi non ha detto sì, niente impronta (e quelle ignote già presenti si cancellano).

- **Cosa costa:** UGO riconosce meno gente da solo. Chi tornerà sarà una persona che ha detto sì,
  non chiunque sia passato davanti alla camera.
- **Cosa tocca:** cambia ADR-057 (decisione del proprietario, nuovo ADR); `enrollment.py` e il
  percorso dell'arruolamento; i minori non registrati (C3) escono dal problema perché senza «sì» non
  si crea nulla. **Non l'ho costruito.**
- **Cosa resta al revisore:** se un «sì» a voce, dato a UGO, basta come consenso esplicito o serve
  una forma più formale.

## 3. Legge e foro, coerenti con dove sta la persona

**Il problema** `[NON VERIFICATO]`: oggi «Legge italiana, foro Kampala». Le due cose non
coincidono, e un consumatore UE di norma non perde il foro del proprio Paese (Bruxelles I-bis,
Roma I): la clausola non regge per lui, e «salvo quanto previsto inderogabilmente» attenua senza
risolvere. Per le autorità: senza uno stabilimento principale nell'UE non c'è un «punto unico»
(art. 56), e ogni autorità dei Paesi degli interessati può agire. Per un utente italiano, il
Garante, già citato nell'informativa.

**Decisione** `[PROPOSTA]`, con la distinzione per la sede dell'utente (**i cinque sono un misto**):

- utenti in Italia/UE: **legge e tribunali italiani** (e il foro di residenza del consumatore dove la
  legge lo impone);
- utenti in Uganda: **legge ugandese e Kampala**;
- se un utente è altrove: da decidere caso per caso col revisore.

Questo richiede **due clausole** nei termini. **Un limite pratico** `[NON VERIFICATO]`: una sentenza
italiana contro una società senza beni nell'UE è difficile da eseguire in Uganda; per il consumatore
conta comunque poter agire nel proprio Paese, e il Garante può agire senza passare dai tribunali.

## 4. Le cinque sessioni: 3 in Italia, 2 in Uganda

Il parere (§5.1) dice che dove stanno i partecipanti cambia quale parere serve. Con questa
composizione servono **due cose separate**:

- **I 3 in Italia:** il parere del revisore su 1 (rappresentante, base del trasferimento) **prima**
  che partano. Fino ad allora: **camera spenta** o consenso scritto esplicito (§6 del parere).
- **I 2 in Uganda:** un parere sulla Data Protection and Privacy Act 2019 (registrazione presso
  l'autorità ugandese, consenso). Di quella legge conosco solo il nome dell'atto.
- Per tutti: solo adulti, scheda di consenso firmata prima, creatura di prova buttata alla fine
  (già nel parere §5).

**Un'osservazione pratica** `[IPOTESI]`: i 2 in Uganda non richiedono un rappresentante UE né il capo
V, quindi potrebbero partire per primi, dopo il parere ugandese. Ma sono **2 su 5**: il criterio si
scrive su quante persone su cinque, e senza i 3 in Italia non si chiude. Cominciare dagli ugandesi
dà i primi tempi e la prima prova del «giorno dopo», non la chiusura.

## 5. Domande al revisore, aggiornate

1. Italia è una ditta individuale il cui titolare è anche amministratore della società ugandese:
   conviene lasciarla fuori dal ruolo di titolare (1.A)? **Il proprietario ha deciso che la ditta sia
   il rappresentante UE: c'è conflitto, dato che è anche amministratore del titolare?** Cosa rischia
   personalmente, come amministratore e come rappresentante, in Italia e in Uganda?
2. Il rappresentante UE (art. 27) e la base per l'accesso dall'Uganda: cosa serve?
3. L'opt-in sul volto, con un «sì» a voce detto a UGO, è un consenso esplicito sufficiente?
4. Legge e foro, per la distinzione UE / Uganda: le due clausole separate reggono?
5. Per i partecipanti in Uganda: la DPPA 2019, registrazione e consenso.
6. La DPIA (art. 35): serve prima di distribuire, e chi la firma?

## 6. Cosa questa nota non fa

- Non verifica gli articoli, non conosce i contratti dei fornitori, non valuta la legge ugandese.
- Non decide al posto del proprietario: le tre decisioni restano sue.
- Non modifica nessuna pagina legale e nessun codice. Le correzioni a informativa e termini e il
  nuovo ADR si scrivono **dopo** le decisioni.
