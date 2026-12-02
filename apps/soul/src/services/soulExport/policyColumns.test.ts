import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as db from "@ugo/db";
import { describe, expect, it } from "vitest";
import { TABLES } from "./policyTables.js";

/**
 * Le COLONNE di una tabella esportata, una per una (UGOMKT-7).
 *
 * `policy.test.ts` e `exportCoverage.test.ts` controllano le **tabelle**: una nuova deve essere decisa. Nessuno
 * controllava le **colonne**: sei colonne commerciali sono state aggiunte a `accounts` (abbonamento, budget del
 * mese, avvisi) e sono uscite nell'archivio `.ugosoul` perché `accounts` non le elencava né fra quelle che
 * viaggiano né fra quelle che restano. La CI era verde.
 *
 * Qui, per ogni tabella che ha già regole per colonna (`drop`), le colonne vere dello schema devono essere ESATTAMENTE
 * `keeps ∪ drop`, senza sovrapposizioni. Una colonna nuova fa cadere questo test finché qualcuno non decide da che
 * parte sta. (Non è uno snapshot di tutte le tabelle: sarebbe rumore a ogni migrazione.)
 */

const real = new Map<string, string[]>();
for (const value of Object.values(db)) {
  if (is(value, PgTable)) {
    const config = getTableConfig(value);
    real.set(config.name, config.columns.map((column) => column.name));
  }
}

const withColumnRules = Object.entries(TABLES).filter(([, policy]) => policy.drop !== undefined);

describe("export policy: every column of a table with column-level rules is decided", () => {
  it("reads the real schema, so a broken read cannot pass as 'no columns'", () => {
    expect(real.get("accounts")).toContain("subscription_status");
    expect(withColumnRules.map(([table]) => table)).toEqual(
      expect.arrayContaining(["accounts", "beings", "gosini", "house_chunks", "memories", "transcript_segments"]),
    );
  });

  it.each(withColumnRules)("%s: columns = keeps ∪ drop, with no column on both sides", (table, policy) => {
    expect(policy.keeps, `${table} has \`drop\` but no \`keeps\`: list the columns that travel`).toBeDefined();
    const columns = real.get(table);
    expect(columns, `${table} is not in the schema`).toBeDefined();
    const keeps = new Set(policy.keeps);
    const dropped = new Set(Object.keys(policy.drop ?? {}));
    const decided = new Set([...keeps, ...dropped]);
    const undecided = (columns ?? []).filter((column) => !decided.has(column));
    const stale = [...decided].filter((column) => !(columns ?? []).includes(column));
    const both = [...keeps].filter((column) => dropped.has(column));
    expect(undecided, `${table}: columns nobody decided (they would travel in the archive): ${undecided.join(", ")}`).toEqual([]);
    expect(stale, `${table}: declared but not in the schema any more: ${stale.join(", ")}`).toEqual([]);
    expect(both, `${table}: both kept and dropped: ${both.join(", ")}`).toEqual([]);
  });

  it("the commercial configuration of a house never travels (the gap this test exists for)", () => {
    const dropped = Object.keys(TABLES.accounts?.drop ?? {});
    for (const column of [
      "subscription_status",
      "subscription_plan",
      "monthly_budget_usd",
      "warning_enabled",
      "warning_scope",
      "warning_days",
    ]) {
      expect(dropped, `${column} must stay out of the export`).toContain(column);
      expect(TABLES.accounts?.keeps ?? []).not.toContain(column);
    }
  });
});
