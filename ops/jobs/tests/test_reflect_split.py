"""La divisione dei ricordi proposti dal modello (funzione pura, nessun database né rete).

Sta qui perché un sogno con «0 ricordi» e il diario scritto è silenzioso: il modello può non averne
proposti, oppure averli proposti con un tipo che non conosciamo («episodio» invece di «episode») e
averli scartati noi. Il report del sogno ora dice quale dei due casi è.
"""

from ugo_jobs.reflect import MAX_MEMORIES, CandidateMemory, split_memories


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


def test_a_label_that_does_not_look_like_a_label_is_never_reported() -> None:
    # il tipo lo scrive il modello: niente che somigli a un contenuto finisce nel report
    split = split_memories([memory("Giulia ha traslocato a Milano il 3 marzo"), memory("ok1")])
    assert split.rejected_kinds == ["altro"]


def test_distinct_rejected_labels_are_capped() -> None:
    split = split_memories([memory(f"tipo_{chr(97 + i)}") for i in range(9)])
    assert len(split.rejected_kinds) == 5
    assert split.wrong_kind == 9


def test_over_the_cap_is_counted_separately() -> None:
    split = split_memories([memory("fact") for _ in range(MAX_MEMORIES + 3)])
    assert len(split.kept) == MAX_MEMORIES
    assert split.over_cap == 3
    assert split.wrong_kind == 0


def test_nothing_offered_is_nothing_lost() -> None:
    split = split_memories([])
    assert split.kept == []
    assert (split.wrong_kind, split.over_cap) == (0, 0)


def test_report_fields_exist_with_zero_defaults() -> None:
    # il cablaggio verso il report: senza questi campi dream.py non può dire perché scrive zero
    from ugo_jobs.reflect import ReflectResult

    r = ReflectResult(memories_written=0, desires_written=0, diary_written=True)
    assert (r.memories_offered, r.memories_wrong_kind, r.memories_over_cap) == (0, 0, 0)
    assert (r.desires_offered, r.desires_over_cap, r.rejected_kinds) == (0, 0, [])
