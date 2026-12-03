"""Misura: quante volte il sogno scrive zero ricordi (o zero desideri) col modello vero.

NON e' un test e non gira nella CI normale: il nome non comincia per `test_`, quindi
`pytest` lo ignora; si lancia a mano, per nome (`pytest tests/measure_reflect.py -s`), dal
workflow `measure-dream.yml`. Costa denaro vero su OpenRouter (ADR-125): N chiamate del
modello batch piu' i relativi embedding.

Perche' esiste: due fallimenti intermittenti di `test_dream` in CI (0 ricordi con il diario
scritto; JSON non valido) non dicono QUANTO spesso il sogno si perde. Senza la frequenza, ogni
cambio al comportamento (alias italiani per i tipi, soglia sui desideri) e' una scommessa.
La misura gira `run_reflect` N volte sullo stesso giorno sintetico e classifica ogni esito.

Cosa NON misura: il sogno intero (igiene, backup, recap), solo il passo che scrive ricordi,
diario e desideri; e un solo giorno sintetico, che non e' la varieta' di giorni veri. Il
numero che esce e' valido per QUESTO input: dice se il problema esiste, non quanto pesa in
casa di una persona vera.
"""

from __future__ import annotations

import json
import os
from collections import Counter
from dataclasses import replace
from pathlib import Path

import psycopg
import pytest
from conftest import require_provider_key
from test_dream import DREAM_DATE, make_config, seed_golden_day

from ugo_jobs.config import JobsConfig
from ugo_jobs.reflect import ReflectResult, run_reflect

DEFAULT_RUNS = 20
MAX_RUNS = 40  # tetto duro: ogni giro e' una chiamata a pagamento

# Gli esiti, in ordine di gravita'. Uno solo per giro.
OK = "ok"
ZERO_MEMORIES_NONE_OFFERED = "zero_memories_none_offered"  # il modello non ne ha proposti
ZERO_MEMORIES_ALL_DROPPED = "zero_memories_all_dropped"  # proposti, scartati tutti da noi
ZERO_DESIRES = "zero_desires"  # i ricordi ci sono ma nessun desiderio: il giorno dopo tace
INVALID_JSON = "invalid_json"
OTHER_ERROR = "other_error"


def classify(result: ReflectResult) -> str:
    """L'esito di un giro riuscito (funzione pura). Ricordi prima dei desideri: se manca
    tutto, dice la prima cosa che manca."""
    if result.memories_written == 0:
        if result.memories_offered == 0:
            return ZERO_MEMORIES_NONE_OFFERED
        return ZERO_MEMORIES_ALL_DROPPED
    if result.desires_written == 0:
        return ZERO_DESIRES
    return OK


def classify_error(error: Exception) -> str:
    return INVALID_JSON if "invalid JSON" in str(error) else OTHER_ERROR


def runs_requested() -> int:
    raw = os.environ.get("UGO_MEASURE_RUNS", str(DEFAULT_RUNS))
    try:
        n = int(raw)
    except ValueError:
        pytest.fail(f"UGO_MEASURE_RUNS must be an integer, got {raw!r}")
    if not 1 <= n <= MAX_RUNS:
        pytest.fail(f"UGO_MEASURE_RUNS must be between 1 and {MAX_RUNS}, got {n}")
    return n


def summarise(outcomes: list[str], rejected: Counter[str]) -> dict[str, object]:
    total = len(outcomes)
    counts = Counter(outcomes)
    return {
        "runs": total,
        "ok": counts[OK],
        "ok_pct": round(100 * counts[OK] / total, 1) if total else 0.0,
        "outcomes": dict(sorted(counts.items())),
        "rejected_kinds": dict(sorted(rejected.items())),
    }


def test_measure_reflect_zero_rate(pg_url: str, minio: dict[str, str]) -> None:
    require_provider_key()
    runs = runs_requested()
    # Il tetto di casa (0,50 $/giorno) e' fatto per il sogno di una notte, non per N giri: la
    # misura lo alza per se' sola, e il tetto vero nel workflow e' MAX_RUNS.
    cfg: JobsConfig = replace(make_config(pg_url, minio), daily_budget_usd=10.0)

    with psycopg.connect(pg_url) as conn:
        seed_golden_day(conn, cfg)

    outcomes: list[str] = []
    rejected: Counter[str] = Counter()
    errors: list[str] = []
    for index in range(runs):
        # una connessione per giro: un errore a meta' non sporca il giro dopo
        with psycopg.connect(pg_url) as conn:
            try:
                result = run_reflect(conn, cfg, DREAM_DATE)
            except Exception as error:  # noqa: BLE001 — la misura conta gli errori, non li nasconde
                conn.rollback()
                outcomes.append(classify_error(error))
                # il messaggio dell'errore NON entra nel riepilogo: puo' contenere l'output del
                # modello. Va solo nel log del job, sul giorno sintetico (nessun dato personale).
                errors.append(f"giro {index + 1}: {type(error).__name__}: {str(error)[:300]}")
                continue
        outcomes.append(classify(result))
        rejected.update(result.rejected_kinds)

    summary = summarise(outcomes, rejected)
    text = json.dumps(summary, ensure_ascii=False, indent=2)
    print("\nMISURA_SOGNO " + text)
    for line in errors:
        print("MISURA_SOGNO_ERRORE " + line)

    step_summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if step_summary:
        Path(step_summary).write_text(
            "## Misura del sogno\n\n"
            f"- giri: **{summary['runs']}**, riusciti pieni: **{summary['ok']}** ({summary['ok_pct']}%)\n"
            f"- esiti: `{json.dumps(summary['outcomes'], ensure_ascii=False)}`\n"
            f"- tipi rifiutati: `{json.dumps(summary['rejected_kinds'], ensure_ascii=False)}`\n\n"
            "Un solo giorno sintetico: dice se il problema esiste, non quanto pesa in una casa vera.\n",
            encoding="utf-8",
        )
    # La misura non e' un giudizio: non fallisce se il sogno si perde, altrimenti il numero che
    # serve sparirebbe dietro un rosso. Fallisce solo se non ha potuto misurare (chiave, budget).
    assert len(outcomes) == runs
