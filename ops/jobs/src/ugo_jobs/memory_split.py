"""Quali ricordi proposti dal modello si tengono, e perché gli altri no (funzione pura, nessun I/O).

Sta in un file suo perché `reflect.py` superava le 200 righe (regola 10), e perché è la parte che un sogno a
«0 ricordi» deve poter spiegare: il modello può non averne proposti, oppure averli proposti con un tipo che
non conosciamo («episodio» invece di «episode») e averli scartati noi.

**Cosa entra nei log.** Il `kind` lo scrive il modello, quindi è testo non fidato: una forma controllata
(`^[a-z_]{1,20}$`) NON basta, perché una parola di quindici lettere può essere un nome o un dato. Per questo
nel rapporto finisce un'etichetta SOLO se è una di quelle di una lista chiusa (`NEAR_MISSES`), o una delle due
etichette fisse sotto; tutto il resto è «altro». Nessun testo del modello arriva mai nel rapporto.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Generic, Protocol, TypeVar

MAX_MEMORIES = 20
ALLOWED_KINDS = {"fact", "preference", "episode", "insight"}

# Gli sbagli che ci aspettiamo davvero: il prompt è in italiano e i tipi sono in inglese, quindi l'italiano e i
# plurali sono i sospettati. Una lista CHIUSA: un'etichetta fuori da qui non viene mai riportata.
NEAR_MISSES = frozenset(
    {
        "fatto", "fatti", "preferenza", "preferenze", "episodio", "episodi", "intuizione", "intuizioni",
        "ricordo", "ricordi", "facts", "preferences", "episodes", "insights", "memory", "memories",
        "event", "events", "note", "notes",
    }
)
# Il tipo giusto scritto male (maiuscole, spazi, a-capo): la causa più banale, e si riporta senza il testo.
LABEL_CASE_OR_SPACES = "maiuscole_o_spazi"
LABEL_OTHER = "altro"
MAX_REPORTED_LABELS = 5


class HasKind(Protocol):
    kind: str


T = TypeVar("T", bound=HasKind)


@dataclass
class MemorySplit(Generic[T]):
    kept: list[T]
    wrong_kind: int
    over_cap: int
    rejected_kinds: list[str]


def label_for(kind: str) -> str:
    """L'etichetta con cui un tipo rifiutato compare nel rapporto: mai il testo del modello."""
    normalized = kind.strip().lower()
    if normalized in ALLOWED_KINDS:
        return LABEL_CASE_OR_SPACES
    return normalized if normalized in NEAR_MISSES else LABEL_OTHER


def split_memories(offered: Sequence[T]) -> MemorySplit[T]:
    """Quali ricordi proposti si tengono, e perché gli altri no."""
    right = [m for m in offered if m.kind in ALLOWED_KINDS]
    wrong = [m for m in offered if m.kind not in ALLOWED_KINDS]
    labels = sorted({label_for(m.kind) for m in wrong})
    return MemorySplit(
        kept=right[:MAX_MEMORIES],
        wrong_kind=len(wrong),
        over_cap=max(0, len(right) - MAX_MEMORIES),
        rejected_kinds=labels[:MAX_REPORTED_LABELS],
    )
