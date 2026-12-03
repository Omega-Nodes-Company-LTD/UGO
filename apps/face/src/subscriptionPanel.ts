// il sottopercorso, MAI la radice: la radice di @ugo/shared importa `node:crypto`, e nel browser il muso non parte
import {
  subscriptionLifecycleSchema,
  subscriptionPlansSchema,
  type SubscriptionLifecycle,
} from "@ugo/shared/subscription";
import { nameMatches } from "./names.js";

/**
 * «Il tuo abbonamento», sul chiosco (ADR-139, UGOMKT-8).
 *
 * Vive dentro «I tuoi dati» e ne eredita i patti (ADR-090): **leggere** si può col token del chiosco
 * (sono date, non contenuti), **agire** — disdire, recedere — vuole il token dell'account digitato lì
 * per lì, e una parola scritta per confermare. Su uno schermo che passano tutti, un click solo non
 * è un consenso a una cosa che non si disfa da qui.
 *
 * Il rinnovo automatico si dice **prima** che avvenga: il giorno, e che si può disdire. Compare solo
 * se soul ha la funzione accesa (le rotte esistono): spenta rispondono 404 e il blocco non c'è.
 *
 * Non ci sono prezzi, e non c'è la prova da aprire: il prezzo è dell'operatore e il listino dei piani
 * non lo legge la casa. Cosa NON si può fare da qui lo dice il testo, non un bottone che risponde 403.
 */

export type SubscriptionVerdict = "hidden" | "ready";

/**
 * Quando il blocco compare, senza un contratto in più: spenta la rotta **non esiste** (404); un guasto
 * o un rifiuto non la fanno comparire — un blocco su qualcosa che non sai se c'è è peggio di niente.
 */
export function subscriptionVerdict(status: number): SubscriptionVerdict {
  return status === 200 ? "ready" : "hidden";
}

/** Le parole del rifiuto, distinte perché sono cose diverse. */
export function subscriptionRefusal(status: number): string {
  if (status === 401 || status === 403) {
    return "Serve il token dell'account: questo schermo lo vedono tutti, e disdire o recedere non può dipendere da chi ci passa davanti.";
  }
  if (status === 409) return "Adesso non si può: lo stato dell'abbonamento è cambiato. Ricarico.";
  if (status === 404) return "Questa funzione non è accesa su questa casa.";
  return `Non ci sono riuscito (${String(status)}). Riprova, o fallo dal pannello.`;
}

const day = (iso: string): string => new Date(iso).toLocaleDateString("it-IT");

/** Cosa dice l'abbonamento, in italiano. Funzione pura: niente rete, niente pagina. */
export function lifecycleLines(lc: SubscriptionLifecycle): string[] {
  const lines: string[] = [];
  if (lc.trialDaysLeft !== null && lc.trialEndsAt !== null) {
    lines.push(`Prova senza carta: restano ${String(lc.trialDaysLeft)} giorni (fino al ${day(lc.trialEndsAt)}).`);
  }
  if (lc.renewsOn !== null) {
    lines.push(
      `Si rinnova da solo il ${day(lc.renewsOn)}${lc.renewalSoon ? " (tra poco)" : ""}. Puoi disdire prima: resta attivo fino a quel giorno.`,
    );
  }
  if (lc.endsOn !== null) lines.push(`Disdetta chiesta: finisce il ${day(lc.endsOn)} e non si rinnova.`);
  if (lc.withdrawalEndsAt !== null) lines.push(`Puoi recedere fino al ${day(lc.withdrawalEndsAt)}.`);
  if (lc.withdrawnAt !== null) {
    lines.push(`Recesso fatto il ${day(lc.withdrawnAt)}. Il rimborso lo fa chi incassa: qui non è detto che sia già avvenuto.`);
  }
  if (lines.length === 0 && lc.status === "suspended") lines.push("L'abbonamento è sospeso.");
  return lines;
}

/** Quali gesti ha senso offrire adesso: un bottone che risponderebbe sempre 409 è peggio di nessun bottone. */
export function availableActs(lc: SubscriptionLifecycle): { cancel: boolean; withdraw: boolean; trial: boolean } {
  return {
    cancel: lc.renewsOn !== null,
    withdraw: lc.withdrawalEndsAt !== null,
    // la prova si apre una volta, e solo da `none`: dopo, il bottone risponderebbe sempre 409
    trial: lc.status === "none" && lc.trialStartedAt === null,
  };
}

/** L'invito alla prova: dice cosa succede PRIMA, e che non vuole una carta. */
export function trialInvite(lc: SubscriptionLifecycle): string {
  return `Puoi aprire una prova di ${String(lc.trialDays)} giorni, senza carta: scegli il piano e scrivi «${TRIAL_WORD}». Finita, non si rinnova da sola e non addebita niente.`;
}

export interface SubscriptionElements {
  box: HTMLElement;
  lines: HTMLElement;
  /** dove si scrive la parola di conferma */
  confirm: HTMLInputElement;
  cancel: HTMLElement;
  withdraw: HTMLElement;
  /** la scelta del piano e il bottone per aprire la prova */
  plan: HTMLSelectElement;
  trial: HTMLElement;
}

export interface SubscriptionDeps {
  soulHttp: string;
  /** il token digitato adesso, o quello del chiosco */
  acting: () => string | undefined;
  say: (text: string) => void;
}

export interface SubscriptionPanel {
  /** chiede a soul come sta l'abbonamento; da chiamare all'apertura e col token nuovo */
  refresh: () => Promise<void>;
  /** la parola scritta non sopravvive alla chiusura */
  reset: () => void;
}

export const CANCEL_WORD = "disdici";
export const WITHDRAW_WORD = "recedo";
export const TRIAL_WORD = "prova";

export function mountSubscription(elements: SubscriptionElements, deps: SubscriptionDeps): SubscriptionPanel {
  const headers = (token: string | undefined): Record<string, string> =>
    token === undefined || token === "" ? {} : { authorization: `Bearer ${token}` };

  const hide = (): void => {
    elements.box.hidden = true;
  };

  /** I piani scelgibili: solo codice e nome. Un guasto o una risposta fuori contratto = nessun piano, e niente prova da offrire. */
  const loadPlans = async (): Promise<{ code: string; label: string }[]> => {
    try {
      const response = await fetch(`${deps.soulHttp}/v1/account/subscription/plans`, { headers: headers(deps.acting()) });
      if (!response.ok) return [];
      const parsed = subscriptionPlansSchema.safeParse(await response.json());
      return parsed.success ? parsed.data.plans : [];
    } catch {
      return [];
    }
  };

  const refresh = async (): Promise<void> => {
    try {
      const response = await fetch(`${deps.soulHttp}/v1/account/subscription`, { headers: headers(deps.acting()) });
      if (subscriptionVerdict(response.status) === "hidden") {
        hide();
        return;
      }
      // una risposta che non è quella del contratto non si disegna: meglio niente che una data inventata
      const parsed = subscriptionLifecycleSchema.safeParse(await response.json());
      if (!parsed.success) {
        hide();
        return;
      }
      const lines = lifecycleLines(parsed.data);
      const acts = availableActs(parsed.data);
      const plans = acts.trial ? await loadPlans() : [];
      const canTrial = acts.trial && plans.length > 0;
      if (canTrial) lines.push(trialInvite(parsed.data));
      elements.plan.replaceChildren(new Option("— quale piano? —", ""));
      for (const plan of plans) elements.plan.append(new Option(plan.label, plan.code));
      elements.box.hidden = lines.length === 0;
      elements.lines.replaceChildren();
      for (const text of lines) {
        const row = document.createElement("li");
        row.textContent = text;
        elements.lines.append(row);
      }
      elements.cancel.hidden = !acts.cancel;
      elements.withdraw.hidden = !acts.withdraw;
      elements.plan.hidden = !canTrial;
      elements.trial.hidden = !canTrial;
      elements.confirm.hidden = !acts.cancel && !acts.withdraw && !canTrial;
    } catch {
      // senza rete il chiosco vive lo stesso; questo blocco semplicemente non compare
      hide();
    }
  };

  const act = (path: string, word: string, done: string, body: unknown = {}): void => {
    if (!nameMatches(elements.confirm.value, word)) {
      deps.say(`Scrivi «${word}» per confermare.`);
      return;
    }
    const token = deps.acting();
    if (token === undefined || token === "") {
      deps.say(subscriptionRefusal(401));
      return;
    }
    void (async () => {
      const response = await fetch(`${deps.soulHttp}${path}`, {
        method: "POST",
        headers: { ...headers(token), "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        deps.say(subscriptionRefusal(response.status));
        if (response.status === 409) await refresh();
        return;
      }
      elements.confirm.value = "";
      deps.say(done);
      await refresh();
    })().catch(() => {
      deps.say("Non ci sono riuscito: la connessione è caduta. Riprova.");
    });
  };

  elements.cancel.addEventListener("click", () => {
    act("/v1/account/subscription/cancel", CANCEL_WORD, "Fatto: non si rinnova. Resta attivo fino alla fine del periodo pagato.");
  });
  elements.trial.addEventListener("click", () => {
    if (elements.plan.value === "") {
      deps.say("Prima scegli il piano.");
      return;
    }
    act(
      "/v1/account/subscription/trial",
      TRIAL_WORD,
      "Prova aperta, senza carta. Se non fai niente non si rinnova e non addebita.",
      { plan: elements.plan.value },
    );
  });
  elements.withdraw.addEventListener("click", () => {
    act(
      "/v1/account/subscription/withdraw",
      WITHDRAW_WORD,
      "Recesso registrato. Il rimborso lo fa chi incassa: non è ancora avvenuto.",
    );
  });

  return {
    refresh,
    reset: () => {
      elements.confirm.value = "";
    },
  };
}
