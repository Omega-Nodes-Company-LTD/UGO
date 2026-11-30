"""La parte pura della misura del sogno (`measure_reflect.py`): la classificazione degli esiti.
Il giro col modello vero non e' un test: si lancia a mano, per nome."""

from collections import Counter

from measure_reflect import (
    INVALID_JSON,
    OK,
    OTHER_ERROR,
    ZERO_DESIRES,
    ZERO_MEMORIES_ALL_DROPPED,
    ZERO_MEMORIES_NONE_OFFERED,
    classify,
    classify_error,
    summarise,
)

from ugo_jobs.reflect import ReflectResult


def result(memories: int, desires: int, offered: int) -> ReflectResult:
    return ReflectResult(
        memories_written=memories,
        desires_written=desires,
        diary_written=True,
        memories_offered=offered,
    )


def test_a_full_run_is_ok() -> None:
    assert classify(result(3, 2, 3)) == OK


def test_zero_memories_tells_whether_the_model_or_we_lost_them() -> None:
    assert classify(result(0, 1, 0)) == ZERO_MEMORIES_NONE_OFFERED
    assert classify(result(0, 1, 4)) == ZERO_MEMORIES_ALL_DROPPED


def test_memories_without_desires_is_its_own_outcome() -> None:
    # il caso che pesa per UGOMKT-11: senza desideri il giorno dopo la creatura tace
    assert classify(result(2, 0, 2)) == ZERO_DESIRES


def test_zero_memories_wins_over_zero_desires() -> None:
    assert classify(result(0, 0, 0)) == ZERO_MEMORIES_NONE_OFFERED


def test_errors_are_split_into_invalid_json_and_the_rest() -> None:
    assert classify_error(RuntimeError("batch model returned invalid JSON for X: boom")) == INVALID_JSON
    assert classify_error(RuntimeError("daily LLM budget exhausted")) == OTHER_ERROR


def test_summary_counts_and_percentage() -> None:
    summary = summarise([OK, OK, ZERO_DESIRES, INVALID_JSON], Counter({"episodio": 2}))
    assert summary["runs"] == 4
    assert summary["ok"] == 2
    assert summary["ok_pct"] == 50.0
    assert summary["rejected_kinds"] == {"episodio": 2}
