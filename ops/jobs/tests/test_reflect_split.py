"""La divisione dei ricordi proposti dal modello (funzione pura, nessun database né rete).

Sta qui perché un sogno con «0 ricordi» e il diario scritto è silenzioso: il modello può non averne
proposti, oppure averli proposti con un tipo che non conosciamo («episodio» invece di «episode») e
averli scartati noi. Il report del sogno ora dice quale dei due casi è.

Il `kind` lo scrive il modello, quindi è testo non fidato: nel report entrano SOLO etichette di una
lista chiusa. Una forma controllata (lettere minuscole, ≤ 20) non basterebbe, perché «giulia_a_milano»
la rispetta.
"""

import pytest

from ugo_jobs.memory_split import (
    LABEL_CASE_OR_SPACES,
    LABEL_OTHER,
    MAX_MEMORIES,
    MAX_REPORTED_LABELS,
    NEAR_MISSES,
    label_for,
    split_memories,
)
from ugo_jobs.reflect_types import CandidateMemory, ReflectResult


def memory(kind: str, text: str = "Giulia ha traslocato") -> CandidateMemory:
    return CandidateMemory(kind=kind, text=text, importance=0.5)


def test_keeps_the_allowed_kinds_and_counts_nothing_lost() -> None:
    split = split_memories([memory("fact"), memory("preference"), memory("episode"), memory("insight")])
    assert len(split.kept) == 4
    assert (split.wrong_kind, split.over_cap, split.rejected_kinds) == (0, 0, [])


def test_italian_labels_are_dropped_and_named() -> None:
    # il caso che sospettiamo: il prompt è in italiano, i tipi sono in inglese
    split = split_memories([memory("episodio"), memory("fatto"), memory("fact")])
    assert [m.kind for m in split.kept] == ["fact"]
    assert split.wrong_kind == 2
    assert split.rejected_kinds == ["episodio", "fatto"]


def test_all_wrong_kinds_means_zero_kept_but_not_zero_offered() -> None:
    offered = [memory("episodio"), memory("fatto")]
    split = split_memories(offered)
    assert split.kept == []
    assert split.wrong_kind == len(offered)


@pytest.mark.parametrize(
    "kind",
    [
        # una parola di quindici lettere o meno rispetta la FORMA di un'etichetta e può essere un nome
        "giulia_a_milano",
        "giulia",
        "mario_rossi",
        "codice_a_barre",
        "Giulia ha traslocato a Milano il 3 marzo",
        "ok1",
        "",
    ],
)
def test_a_label_outside_the_closed_list_is_never_reported(kind: str) -> None:
    split = split_memories([memory(kind)])
    assert split.rejected_kinds == [LABEL_OTHER]
    assert kind not in split.rejected_kinds


@pytest.mark.parametrize("kind", ["Fact", " fact", "fact ", "FACT", "fact\n", "\tEpisode\n"])
def test_the_right_kind_written_badly_is_named_without_its_text(kind: str) -> None:
    # la causa più banale (maiuscole, spazi, a-capo): si riporta con un'etichetta fissa, mai con il testo
    split = split_memories([memory(kind)])
    assert split.kept == []
    assert split.rejected_kinds == [LABEL_CASE_OR_SPACES]


def test_a_trailing_newline_cannot_smuggle_a_label_through() -> None:
    # `$` in Python combacia anche prima di un a-capo finale: con una lista chiusa non conta più
    assert label_for("giulia\n") == LABEL_OTHER
    assert label_for("fatto\n") == "fatto"


def test_only_closed_list_labels_or_the_two_fixed_ones_can_appear() -> None:
    kinds = ["fatto", "Fact", "giulia_milano", "episodes", "x" * 400, "ricordo\n"]
    split = split_memories([memory(kind) for kind in kinds])
    allowed = set(NEAR_MISSES) | {LABEL_CASE_OR_SPACES, LABEL_OTHER}
    assert set(split.rejected_kinds) <= allowed


def test_distinct_rejected_labels_are_capped() -> None:
    kinds = sorted(NEAR_MISSES)[: MAX_REPORTED_LABELS + 4]
    split = split_memories([memory(kind) for kind in kinds])
    assert len(split.rejected_kinds) == MAX_REPORTED_LABELS
    assert split.wrong_kind == len(kinds)


def test_over_the_cap_is_counted_separately() -> None:
    split = split_memories([memory("fact") for _ in range(MAX_MEMORIES + 3)])
    assert len(split.kept) == MAX_MEMORIES
    assert split.over_cap == 3
    assert split.wrong_kind == 0


def test_nothing_offered_is_nothing_lost() -> None:
    split = split_memories([])
    assert split.kept == []
    assert (split.wrong_kind, split.over_cap) == (0, 0)


def test_the_selection_is_what_the_dream_always_did() -> None:
    # il comportamento non è cambiato: i tipi ammessi, i primi 20, nell'ordine in cui sono arrivati
    offered = [memory("fact", f"ricordo numero {i}") for i in range(25)]
    assert [m.text for m in split_memories(offered).kept] == [m.text for m in offered[:MAX_MEMORIES]]


def test_report_fields_exist_with_zero_defaults() -> None:
    # il cablaggio verso il report: senza questi campi dream.py non può dire perché scrive zero
    r = ReflectResult(memories_written=0, desires_written=0, diary_written=True)
    assert (r.memories_offered, r.memories_wrong_kind, r.memories_over_cap) == (0, 0, 0)
    assert (r.desires_offered, r.desires_over_cap, r.rejected_kinds) == (0, 0, [])
