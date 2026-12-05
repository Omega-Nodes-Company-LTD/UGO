import { auditLog, type AuditOutcome, type DbClient } from "@ugo/db";
import type { TenantContext } from "./tenantAuth.js";

/**
 * Chi ha fatto cosa (ADR-049).
 *
 * Un solo punto di scrittura, per la stessa ragione per cui `llmClient` è il
 * solo punto di chiamata al provider: un giornale che si scrive da sei posti
 * diversi diverge, e un audit log divergente è peggio di nessun audit log,
 * perché sembra completo.
 *
 * **Non solleva mai.** NIS2 §2 chiede degradazione graduale: il fallimento di
 * un servizio non bloccante non deve mandare giù la richiesta. Un `insert` che
 * fallisce viene registrato come warning e la richiesta prosegue — l'alternativa
 * sarebbe che un disco pieno renda impossibile cancellare una persona, cioè che
 * la conformità impedisca la conformità.
 *
 * Il prezzo di quella scelta è che un audit mancante non si nota, quindi il
 * warning esiste apposta: è l'unico posto da cui si scopre che il giornale ha
 * un buco.
 *
 * Il vocabolario dei verbi copre **ciò che il sistema sa fare oggi**, e
 * `ugo casa nuova` ha appena aggiunto i suoi due. Revoca di un token e chiusura
 * di una casa restano fuori per la stessa ragione: nessun codice le compie
 * ancora, e dichiararne il verbo sarebbe un giornale che promette righe che non
 * scriverà mai.
 */

/** Gli atti che si registrano. Chiusa: un verbo nuovo è una decisione. */
export const AUDIT_VERBS = [
  /** un token assente o non valido su una rotta protetta */
  "denied",
  /** l'intera casa consegnata in chiaro a chi l'ha chiesta (GDPR, portabilità) */
  "export",
  /** una persona cancellata dalla memoria della casa (diritto all'oblio) */
  "forget",
  /** un sogno chiesto fuori dall'orario in cui sarebbe partito da solo */
  "dream_requested",
  /** il sogno notturno di una casa è andato a buon fine (scritto dal job) */
  "dream_completed",
  /** il sogno notturno di una casa è fallito (scritto dal job) */
  "dream_failed",
  /** una famiglia nuova sotto lo stesso server (`ugo casa nuova`) */
  "account_created",
  /** UGOMKT-7: l'operatore ha cambiato lo stato di abbonamento di una casa (configurazione, non un pagamento) */
  "account_subscription_set",
  /** ADR-135: l'operatore ha creato o cambiato un piano del listino: nel giornale il codice, mai un testo */
  "plan_set",
  /** ADR-136: l'operatore ha registrato una ricevuta (o uno storno) di una casa: nel giornale gli id, mai l'importo */
  "receipt_recorded",
  /** ADR-135: l'operatore ha aggiunto un tasso di cambio (a mano o dalla BCE): nel giornale la data, mai altro */
  "exchange_rate_set",
  /** un token emesso: nel giornale il suo id, mai il segreto */
  "token_issued",
  /** ADR-100: una chiave di casa bruciata dal pannello, non da psql */
  "token_revoked",
  /** un cliente nuovo della casa (ADR-057) */
  "customer_created",
  /** un cliente archiviato: la reception gli si chiude */
  "customer_archived",
  // ADR-093: la cancellazione GDPR di un cliente — cascade + bucket. La riga
  // di audit è metà del senso dell'operazione: senza, «abbiamo cancellato X
  // il giorno Y» non si può più dire
  "customer_forgotten",
  /** un token cliente emesso: nel giornale il suo id, mai il segreto */
  "customer_token_issued",
  /** un token cliente revocato */
  "customer_token_revoked",
  /** una richiesta raccolta dalla reception (ADR-052) */
  "ticket_created",
  /** un ticket triagiato dal pannello */
  "ticket_status_changed",
  /** una fonte di conoscenza collegata a un cliente (ADR-054) */
  "customer_source_added",
  /** UGOMKT-23: il titolare approva o revoca un documento come fonte di risposte (ADR-143) */
  "customer_document_approval_set",
  /** UGOMKT-23: un cliente passa a «solo da documenti approvati» o torna com'era (ADR-143) */
  "customer_answer_mode_set",
  /** ADR-057: un volto ignoto ha preso un nome — chi ha insegnato cosa */
  "face_claimed",
  /** un'impronta ignota distrutta dal pannello, una per una */
  "print_destroyed",
  /** le impronte ignote scadute, portate via dalla retention */
  "prints_expired",
  /** ADR-058: una mela data da un cliente — il gosino premiato, mai il testo */
  "customer_reward_given",
  /** ADR-060: la casa si è iscritta a un feed */
  "feed_added",
  /** ADR-060: un feed disdetto — il cascade porta via anche gli item */
  "feed_removed",
  // ADR-091: rimettere in chiaro i ricordi cifrati tocca il testo di ogni
  // riga di una casa. Se una cosa del genere non lascia traccia, non è mai
  // successa per chi legge il giornale dopo
  "memories_plaintext",
  /** ADR-099: una parentela proposta a un'altra casa — gli id, mai l'etichetta */
  "tie_proposed",
  /** ADR-099: il consenso dell'altra casa, che è ciò che apre la porta */
  "tie_accepted",
  /** ADR-099: la revoca, di una parte o dell'altra */
  "tie_revoked",
  /** ADR-099: una cartolina spedita — l'id della pratica, mai il testo */
  "parcel_sent",
  /** ADR-104: un esemplare messo a riposo — resta, non risponde più */
  "gosino_retired",
  /** ADR-104: e rimesso in servizio, perché ritirare non è cancellare */
  "gosino_restored",
  /** ADR-104: un ricordo scritto a mano dal titolare — l'id, mai il testo */
  "memory_written",
  /** ADR-104: una riunione buttata, segmenti compresi (cancellazione vera) */
  "meeting_deleted",
  /** ADR-122: per quante ore questa casa tiene le foto — il numero, non le foto */
  "album_retention_set",
  /** ADR-122: le foto scadute, portate via dalla durata scelta. Il conteggio */
  "photos_expired",
  /** ADR-127: un codice di abbinamento chiesto dal pannello — mai il codice */
  "pairing_code_issued",
  /** ADR-127: un dispositivo entrato con un codice — l'id della chiave nata */
  "device_paired",
  /** ADR-138: il pagamento di un'adozione registrato (a mano o dall'incassatore): nel giornale l'id della pratica, mai l'importo né il riferimento */
  "adoption_paid",
  /** ADR-139: una casa ha aperto la propria prova: nel giornale la casa, mai il piano né le date */
  "subscription_trial_started",
  /** ADR-139: una disdetta chiesta dal titolare (l'abbonamento resta attivo fino a fine periodo) */
  "subscription_cancel_requested",
  /** ADR-139: un recesso esercitato dal titolare: il rimborso è di chi incassa */
  "subscription_withdrawn",
  /** ADR-139: un evento di pagamento dell'incassatore applicato: la casa e l'esito, mai importo, riferimento o id dell'evento */
  "subscription_event",
  /** ADR-137: un link d'ingresso emesso dal pannello — mai il segreto */
  "entry_link_issued",
  /** ADR-137: un dispositivo entrato col link — l'id della chiave nata */
  "entry_link_redeemed",
  /** ADR-132: l'anima di una creatura esportata in un archivio .ugosoul — mai la frase, mai il contenuto */
  "soul_export",
  /** ADR-132: un archivio .ugosoul caricato in questa installazione — l'id della casa, mai il contenuto */
  "soul_import",
] as const;
export type AuditVerb = (typeof AUDIT_VERBS)[number];

export interface AuditEntry {
  verb: AuditVerb;
  outcome: AuditOutcome;
  /** assente su un rifiuto: non si sa ancora di che casa si parli */
  accountId?: string | undefined;
  /** chi ha chiesto, se il token diceva qualcosa */
  actor?: TenantContext | null | undefined;
  resourceType?: string | undefined;
  /**
   * L'id della risorsa, o la rotta per un rifiuto.
   *
   * **Mai un nome, mai un testo, mai un segreto** (regola 6, e SECURITY §2: i
   * log devono permettere la ricostruzione forense senza contenere PII). È la
   * sola colonna in cui qualcuno potrebbe essere tentato di scriverne uno, e
   * per questo è l'unica con questo commento.
   */
  resourceId?: string | undefined;
}

export interface AuditLogger {
  /**
   * ADR-062: `on` è la transazione di `inAccount`, quando c'è. Il giornale
   * resta UN punto di scrittura — cambia solo su quale connessione scrive:
   * sotto `ugo_app` una riga attribuita a una casa passa il `WITH CHECK`
   * soltanto dentro la transazione che ha dichiarato quella casa.
   */
  record: (entry: AuditEntry, on?: DbClient) => Promise<void>;
}

export function createAuditLog(
  db: DbClient,
  logger?: { warn: (data: Record<string, unknown>, message: string) => void },
): AuditLogger {
  return {
    async record(entry: AuditEntry, on?: DbClient): Promise<void> {
      try {
        await (on ?? db).insert(auditLog).values({
          verb: entry.verb,
          outcome: entry.outcome,
          accountId: entry.accountId ?? entry.actor?.accountId ?? null,
          tokenId: entry.actor?.tokenId ?? null,
          role: entry.actor?.role ?? null,
          resourceType: entry.resourceType ?? null,
          resourceId: entry.resourceId ?? null,
        });
      } catch (error) {
        // il verbo sì, l'errore no: un messaggio di Postgres può contenere il
        // valore della riga che ha rifiutato, e questa riga finisce nei log
        logger?.warn(
          { verb: entry.verb, reason: error instanceof Error ? error.name : "unknown" },
          "audit log write failed: the journal has a hole",
        );
        // DENTRO una transazione l'errore NON si inghiotte: in Postgres un
        // errore avvelena la transazione, il commit diventa rollback, e la
        // rotta risponderebbe 200 su un lavoro che il database ha buttato —
        // visto in CI su /v1/prints/expire (destroyed: 1, riga ancora lì).
        // Il buco nel giornale è tollerato solo nel percorso fire-and-forget
        if (on !== undefined) throw error;
      }
    },
  };
}
