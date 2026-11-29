---
title: "Primo avvio"
description: "Accendere UGO, metterlo nel dock e fare la prima conversazione."
version: "0.93.0"
last_updated: "2026-11-29"
author: "ThinkPink Studio"
---

# Primo avvio

Serve che il server sia già stato installato (se non lo è, chi lo gestisce trova la procedura in
`docs/OPS_COOLIFY.md`). Da qui in poi ti serve solo il telefono.

## Collegare il telefono a UGO

Di norma UGO sta su un indirizzo web (per esempio `https://ugo.omeganodes.ai`) e **non ti serve
nessuna app o rete particolare**: ti serve il browser e un codice. Se invece chi gestisce il server
lo tiene solo nella rete di casa, vai alla fine di questa sezione.

1. Apri il browser del telefono e vai all'indirizzo di UGO che ti è stato dato. **Deve cominciare per
   `https://`**: su un indirizzo `http://` il telefono si rifiuta di dare il microfono, e UGO resta
   muto per colpa del browser, non sua.
2. Compare la schermata **Fammi entrare**. Scrivi il **codice di abbinamento** che ti ha dato chi
   amministra UGO e tocca **Entra**. Vale dieci minuti e una volta sola; maiuscole, spazi e
   trattino non contano. Se ti è arrivato un link che comincia per `/pair/`, aprilo: il codice si
   scrive da solo e resta da toccare **Entra**.
   Se invece ti è arrivato un link con `/enter/` dentro, non serve nessun codice: aprilo, compare
   **Una creatura ti aspetta**, e tocchi **Entra**.
3. Compare il muso del porcetto su sfondo scuro. Nella barra in alto leggi **connesso**, con un
   pallino verde accanto. Se leggi _disconnesso_, controlla di avere campo o Wi-Fi e ricarica la
   pagina; se torna **Fammi entrare**, il codice era scaduto o già usato: chiedine uno nuovo.

Come si genera il codice, come entrare con l'email e come togliere un telefono sta in
[Entrare da fuori casa](./entrare-da-fuori-casa.md).

**Se UGO sta solo nella rete di casa.** Allora la schermata **Fammi entrare** non compare e serve
essere nella stessa rete: apri l'app **Tailscale** sul telefono, verifica di essere connesso, e vai
all'indirizzo di UGO che ti è stato dato (del tipo `https://ugo.tua-rete.ts.net`, sempre con
`https://`). Senza la rete, il telefono non trova UGO.

## Installarlo come app

Aperto nel browser, UGO è una scheda fra le altre: barra degli indirizzi in cima, e basta un tocco
sbagliato per finire altrove. Installato, occupa tutto lo schermo e ha la sua icona.

1. Menu **⋮** del browser → **Aggiungi a schermata Home** (su alcuni telefoni: _Installa app_).
2. Conferma. Compare l'icona col muso su fondo scuro.
3. **D'ora in poi aprilo da lì**, non dal browser: è la differenza fra una creatura e una pagina web.
4. Metti il telefono nel dock, inclinato verso di te.

Su iPhone il percorso è **Condividi → Aggiungi alla schermata Home**.

Ancora non è un'app scaricata da uno store, ed è voluto: quella arriverà quando UGO dovrà registrare
col telefono in tasca e lo schermo spento. Per il dock questo basta.

## Dargli i sensi

1. Tocca **Attiva sensi** nel foglio dei comandi in fondo allo schermo (su un computer i comandi
   sono la colonna a sinistra, sotto la voce «Sensi»).
2. Compare **Prima di accendere i sensi**: dice chi tiene i dati (OMEGA NODES COMPANY LIMITED),
   a cosa servono microfono e fotocamera, dove vanno le cose che dici e che mostri e per quanto
   si tiene l'impronta di un volto che UGO non conosce (30 giorni). **Scegli tu:**
   - **Sì, voce e fotocamera**: si accendono entrambi. La scelta si ricorda su questo dispositivo,
     quindi la schermata non torna;
   - **Solo la voce**: si apre solo il microfono. La fotocamera **non si accende**, il telefono non
     ne chiede il permesso e nessun volto parte verso UGO. Questa scelta **non si ricorda**: al
     prossimo tocco la schermata torna, e puoi dire sì alla fotocamera;
   - **Non adesso**: non succede niente e la schermata torna al prossimo tocco.
3. Il telefono chiede il permesso per il microfono e, se hai scelto la fotocamera, anche per
   quella: concedili. Senza microfono UGO non ti sente; senza fotocamera non ti segue con lo
   sguardo (e non ti riconosce dal volto).
4. Il pulsante sparisce: da adesso UGO ti ascolta, e se hai scelto la fotocamera le pupille ti
   seguono. UGO sobbalza ai rumori forti.
5. Da questo momento **lo schermo resta acceso** finché UGO è in ascolto: nel dock non si spegne a
   metà discorso. Se cambi app e torni, si riaccende da solo.

> Se il telefono si spegne lo stesso, guarda il risparmio energetico: sotto una certa soglia di
> batteria alcuni telefoni ignorano la richiesta. Nel dock, tienilo alimentato.

> **Una cosa da sapere sull'ascolto continuo.** Di norma ciò che dici viene trascritto dal **server
> di UGO**, che si appoggia a un servizio esterno (OpenAI, tramite OpenRouter): l'audio esce dal
> telefono per quel solo scopo. Se quella strada non funziona su questo dispositivo, il muso ripiega
> sul riconoscimento del **browser**, e quello di Chrome **non è locale**: passa dai server di
> Google. Il pulsante **ti ascolto** chiude il rubinetto in qualsiasi momento. Cosa si conserva e
> per quanto è scritto nell'[informativa sulla privacy](../05-legale/informativa-privacy.md).

### Misurare le orecchie: il metro per scegliere il default

La dettatura di casa diventerà il default **solo con i numeri in mano**, su un telefono vero. Il
metro è semplice e va annotato di fianco a ogni prova:

| Cosa si misura | Come si prova | Soglia per promuoverla a default |
| -------------- | ------------- | -------------------------------- |
| **Ritardo** fra la fine della tua frase e la comparsa del testo | cronometro a occhio, 10 frasi | sotto i 2 secondi in 9 frasi su 10 |
| **Batteria** | un'ora di uso normale, si guarda la percentuale persa | non peggio del riconoscitore del browser |
| **Qualità** | frasi con nomi propri e numeri | UGO capisce i nomi di casa almeno quanto il browser |
| **Ripresa dopo gli errori** | tre volte di fila che la strada muore | torna al browser dichiarandolo, mai muto |

Quando sul tuo telefono i numeri reggono, dire `?stt=locale` una volta basta a fissare la scelta
per quell'installazione: da lì la strada di casa parte da sola. Chi amministra il server può
sempre decidere il contrario.

> **E una sulla voce con cui risponde.** La voce di UGO è **la sua**: viene dal suo corpo, come il
> suo grugnito. Un gosino grosso parla più basso, uno minuto più chiaro, e nessuno può cambiarla —
> se non ti somiglia, la risposta è un'altra nascita. Le frasi che dice vengono sintetizzate da
> ElevenLabs tramite OpenRouter, con un tono che segue il suo umore: **quelle frasi escono di
> casa**, e possono contenere pezzi della vostra vita, perché UGO parla di ciò che ricorda. Ogni
> frase rispetta il tetto di spesa giornaliero, e a tetto raggiunto UGO scende alla voce di casa o
> a quella del telefono senza dire niente a nessuno.
>
> In mezzo c'è la **voce di casa**: se il server di casa ha il servizio di percezione acceso, le
> frasi si sintetizzano lì — gratis, con una voce sempre uguale, e **senza che niente esca di
> casa**. La catena completa è: la sua voce (se c'è budget) → voce di casa → voce del telefono.
> Qualunque gradino manchi, UGO parla comunque.

## La prima conversazione

Se la creatura è appena arrivata e nessuno ha mai parlato con lei, **comincia lei**: appena il suo
corpo si collega ti dice una frase e ti fa una domanda. Cosa dice, come rispondere e cosa non
promette sta in [Il primo incontro](../02-core-features/il-primo-incontro.md).

Da agosto 2026 **non devi toccare niente**: appena accendi i sensi, UGO resta in ascolto. Nei
comandi c'è **ti ascolto**; premilo per spegnere le orecchie quando vuoi parlare senza che senta, e
ripremilo per riaccenderle.

1. Parla, e basta. UGO passa in ascolto (il grugno si muove).
2. Di' qualcosa che valga la pena ricordare, per esempio: `Ciao UGO, il corriere DHL si chiama Ivan`.
   Un mugugno o una parola sola non lo disturbano: sotto le due parole non ascolta, e quando parla
   lui chiude le orecchie — altrimenti si risponderebbe da solo, a spese tue.
3. UGO risponde a voce e sullo schermo compare la frase, come un sottotitolo. In alto, accanto al
   suo nome, leggi il suo umore corrente (per esempio `sereno`).
4. Domani chiedigli `come si chiama il corriere?`: se te lo dice, la memoria funziona.

## Fargli spazio: nascondere i comandi

Quando UGO sta nel dock e nessuno deve toccare niente, i comandi si possono mandare via: tocca
**Nascondi** nella barra in alto (sul telefono: la linguetta sopra il foglio dei comandi). Restano
solo la creatura, il suo umore in alto e una fila di icone in basso per i gesti di ogni giorno.
Il tasto **⌃** in fondo alla fila riporta tutto. UGO si ricorda la scelta: ogni schermo la sua.

## Prossimi Passi

- [Entrare da fuori casa](./entrare-da-fuori-casa.md)
- [Parlare con UGO](../02-core-features/parlare-con-ugo.md)
- [Problemi comuni](../04-troubleshooting/problemi-comuni.md)
