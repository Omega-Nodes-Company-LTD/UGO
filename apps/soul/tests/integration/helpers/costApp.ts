import {
  DEFAULT_CHAT_MODEL,
  DEFAULT_EMBED_MODEL,
  DEFAULT_STT_MODEL,
  DEFAULT_TTS_MODEL,
  DEFAULT_VISION_MODEL,
} from "@ugo/memory";
import { budgetLedger, type DbClient } from "@ugo/db";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../../../src/server.js";
import type { TestHouse } from "./tenancy.js";

/** Il server dei costi e i gesti comuni ai test di abbonamento e avvisi (UGOMKT-7). */

export const OPERATOR = "operator-token";
export const DEFAULT_ALERT_DAYS = 3;
export const TZ = "Europe/Rome";

export function buildCostApp(db: DbClient, extra: { exchangeRateFetcher?: typeof fetch } = {}): FastifyInstance {
  return buildServer({
    db,
    ...extra,
    mqtt: { url: "mqtt://127.0.0.1:1" },
    logger: false,
    features: {
      chat: undefined as never,
      psyche: undefined as never,
      stats: {
        dailyBudgetUsd: 0.5,
        timezone: TZ,
        costs: {
          models: {
            chat: DEFAULT_CHAT_MODEL,
            voice: DEFAULT_TTS_MODEL,
            embeddings: DEFAULT_EMBED_MODEL,
            dictation: DEFAULT_STT_MODEL,
            vision: DEFAULT_VISION_MODEL,
          },
          capAlertDays: DEFAULT_ALERT_DAYS,
        },
      },
      gosini: {},
      internalToken: OPERATOR,
    },
  });
}

/** Il giorno della casa, come lo calcola la rotta: la spesa «di oggi» cade nel mese in corso. */
export const todayInHouse = (): string => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());

export async function spendOn(db: DbClient, house: TestHouse, date: string, costUsd: string): Promise<void> {
  await db.insert(budgetLedger).values({
    accountId: house.id,
    gosinoId: house.gosinoId,
    date,
    provider: "openrouter",
    model: DEFAULT_CHAT_MODEL,
    costUsd,
  });
}

export interface CostsView {
  months: unknown[];
  caps: { month: string; cappedDays: string[]; threshold: number; alert: boolean }[];
  dailyCapUsd: number;
  capAlertDays: number;
  subscription: { status: string; plan: string | null; canEdit: boolean };
  budget: {
    state: string;
    monthlyBudgetUsd: number | null;
    spentUsd: number;
    remainingUsd: number | null;
    projectedDaysLeft: number | null;
    basedOnDays: number;
    alert: boolean;
  };
  warning: { enabled: boolean; scope: string; days: number; applies: boolean };
  pricing: { configured: boolean; note: string };
  /** ADR-135: c'è SOLO per l'operatore */
  commercial?: {
    plan: { code: string; label: string; monthlyPriceEur: number; active: boolean } | null;
    rate: { eurPerUsd: number; rateDate: string; source: string; ageDays: number } | null;
    lastCompleteMonth: MonthMargin;
    currentMonth: MonthMargin;
    basis: string;
  };
}

export interface MonthMargin {
  month: string;
  costUsd: number;
  provisional: boolean;
  state: string;
  planPriceEur: number | null;
  expectedRevenueEur: number;
  costEur: number | null;
  marginEur: number | null;
  marginPct: number | null;
  /** ADR-136: ricevute − storni registrati dall'operatore, e il resto */
  collectedEur: number;
  collectedMarginEur: number | null;
  gapEur: number | null;
  activeUnpaid: boolean;
  prorated: boolean;
  conversion: { ratesUsed: number; maxStaleDays: number; daysBeforeFirstRate: number };
}
