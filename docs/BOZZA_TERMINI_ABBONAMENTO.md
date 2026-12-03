---
title: "Bozza: prova, rinnovo, disdetta e recesso nei termini d'uso"
description: "UGOMKT-8, ADR-139: la bozza del testo che dice a una casa cosa succede con la prova di 30 giorni, il rinnovo automatico, la disdetta e il recesso. Per il revisore legale. NON è un parere e NON è pubblicata."
version: "0.1.0-bozza"
last_updated: "2026-12-03"
author: "Senior Principal Engineer & Privacy Officer"
---

# Bozza: prova, rinnovo, disdetta e recesso nei termini d'uso

**Stato: BOZZA per il revisore legale. NON è un parere legale** (chi l'ha scritta non è un avvocato), **NON è nei termini d'uso pubblicati**
(`documentation/05-legale/termini-d-uso.md` non è stato toccato) e **tutto ciò che è tra `[ ]` è un segnaposto o una domanda**, mai un fatto.
Il codice che la fa rispettare è **spento** (`UGO_PAYMENTS=off`) e si accende solo dopo che il revisore l'ha rivista.

**Come è nata.** Il proprietario ha detto di usare, per quello che manca, **i valori raccomandati, modificabili in seguito**. Qui i valori
raccomandati sono quelli che il codice già fa (30 giorni, nessuna carta, 14 giorni di recesso, rinnovo detto 7 giorni prima), scritti in
parole. Cambiare un valore = cambiare una variabile d'ambiente (`UGO_TRIAL_DAYS`, `UGO_WITHDRAWAL_DAYS`) e questa bozza.

## Il testo proposto (italiano, rivolto alla persona)

### La prova
Puoi aprire una prova di **30 giorni, senza carta**. Per aprirla scegli un piano e scrivi «prova». La prova si apre **una volta sola** per casa.
Quando finisce **non si rinnova da sola e non addebita niente**: l'abbonamento resta sospeso finché non ne apri uno. [Cosa significa «sospeso» per il
servizio ospitato, e se i dati si tengono e per quanto: DA DECIDERE col proprietario e col revisore.]

### L'abbonamento e il rinnovo automatico
Dopo la prova, l'abbonamento lo apri tu dalla pagina di chi incassa i pagamenti [nome del fornitore dei pagamenti: da scegliere]. **Prima del primo
addebito** quella pagina ti dice il prezzo, ogni quanto si rinnova e come si disdice. Si **rinnova da solo** alla fine di ogni periodo pagato, e UGO ti
mostra il giorno del rinnovo (e un «tra poco» nei 7 giorni prima) in «I tuoi dati». Il prezzo è [importo], [IVA inclusa o esclusa: DA DECIDERE].

### La disdetta
Puoi disdire quando vuoi da «I tuoi dati» (serve il token dell'account e scrivere «disdici»). La disdetta **non ferma niente subito**: l'abbonamento resta
attivo fino alla fine del periodo già pagato, poi non si rinnova.

### Il recesso
[DOMANDA AL REVISORE, E1/V4: il diritto di recesso si applica a questo prodotto? A quali persone (consumatori nell'UE? in Uganda?)? Con quale
riferimento normativo? Un «gosino» che nasce alla consegna è un contenuto digitale: il recesso si perde con l'inizio dell'esecuzione, e a quali condizioni?]
**Se si applica**, come il codice oggi: entro **14 giorni dal primo pagamento** (l'ultimo giorno compreso) puoi recedere da «I tuoi dati» (token dell'account e
la parola «recedo»). L'abbonamento passa a «annullato». **Il rimborso lo fa chi incassa**, non UGO: UGO te lo segnala ma non lo esegue, e la
registrazione dello storno arriva quando il rimborso avviene davvero. [Entro quanti giorni arriva il rimborso: DA DECIDERE col fornitore dei pagamenti.]
Se ti riabboni dopo un recesso, i 14 giorni ricominciano (è un contratto nuovo).

### Chi vende
[Chi è il venditore: OMEGA NODES COMPANY LIMITED (Kampala) è titolare e fornitore, confermato dal proprietario (`docs/NOTA_DECISIONE_BASE_GIURIDICA.md`).
Resta aperto: legge e foro per un consumatore nell'UE e per uno in Uganda, il rappresentante UE, la rappresentazione del prezzo e l'IVA.]

## Cosa il codice fa davvero (per non scrivere nei termini una cosa che il sistema non fa)
- La prova si apre dal muso o dalla rotta: una volta, da `none`, con un piano attivo del listino. **Nessuna carta e nessun evento di pagamento.**
- Scaduta, diventa «sospesa» la prima volta che qualcuno guarda (nessun orologio che gira di notte).
- **UGO non incassa niente e non rimborsa niente.** Lo stato «attivo» lo dice solo chi incassa, con un evento firmato [il fornitore e la firma: NON ancora costruiti].
- Il rinnovo è una **data mostrata**, non ancora un addebito: finché non c'è un fornitore dei pagamenti, **non si può promettere «si rinnova da solo»**.
  Questa riga dei termini va pubblicata **solo** quando l'addebito esiste davvero.
- Il rimborso di un recesso è fuori dal sistema.

## Domande per il revisore (aggiunte a `docs/PACCHETTO_REVISORE.md` come H1–H5, E1/V4)
1. Il recesso di 14 giorni si applica? Se sì, con quale riferimento e per quali persone; se no, cosa si scrive al posto.
2. Un rinnovo automatico di un abbonamento a una persona nell'UE e in Uganda: quali informazioni vanno date **prima** e in quale forma?
3. «Sospeso» dopo la prova: i dati della casa si tengono? Per quanto? È compatibile con la minimizzazione e con il diritto all'oblio?
4. IVA: prezzo con o senza? Chi la versa, e per chi?
5. Il testo qui sopra è sufficiente per un consumatore? Cosa manca?

## Cosa questa bozza NON fa
Non modifica i termini d'uso pubblicati, non cita articoli di legge (nessuno è stato verificato), non sceglie il fornitore dei pagamenti, non fissa il prezzo.

## Posizioni provvisorie del proprietario (2026-12-03) — NON sono la risposta del revisore
Il proprietario ha detto di usare **i valori raccomandati, cambiabili in seguito**, al posto della risposta del revisore, che non c'è. Sono **posizioni di lavoro di prodotto, non conclusioni di diritto**: non dicono che la legge le richieda né che basti. Servono a scrivere il testo e a configurare il sistema; **cambiano quando il revisore risponde**.

- **H1 — Recesso:** si **offre** a chiunque, nell'UE o no, sul primo pagamento, per 14 giorni (è ciò che fa il codice). È una scelta commerciale prudente, non l'affermazione che il diritto si applichi. Se il revisore dice che non si applica, si accorcia o si toglie: è `UGO_WITHDRAWAL_DAYS`.
- **H2 — Rinnovo:** prima del primo addebito la pagina di chi incassa dice prezzo, periodo, giorno del rinnovo e come si disdice; UGO lo ripete 7 giorni prima (sul muso, nel pannello e a voce, una volta per periodo). È ciò che fa il codice.
- **H3 — «Sospeso» dopo la prova:** i dati della casa **non si cancellano da soli**; la sospensione è una etichetta amministrativa. La cancellazione resta quella su richiesta (il diritto all'oblio). Nessun termine di conservazione dopo la prova è fissato: **da decidere col revisore**.
- **H4 — IVA:** il listino interno resta **IVA esclusa** (ADR-135); a un consumatore il prezzo si **mostra IVA inclusa**, come in genere si fa. Se e quanta IVA si applichi dipende dalla posizione fiscale del venditore: **da confermare col commercialista**, non l'ho stabilito io.
- **H5 — Sufficienza:** il testo qui sopra è sufficiente **come bozza**. **Non si pubblica nei termini d'uso e `UGO_PAYMENTS` non si accende** finché una persona con titolo non l'ha letto: questa è la condizione che non cambia con un valore raccomandato.

