"""I tipi del passo `reflect`: ciò che il modello propone e ciò che il passo riporta (nessun I/O).

Separati da `reflect.py` perché quel file superava le 200 righe (regola 10).
"""

from __future__ import annotations

from dataclasses import dataclass, field

from pydantic import BaseModel, Field


class CandidateMemory(BaseModel):
    kind: str
    text: str = Field(min_length=3, max_length=2000)
    importance: float = Field(ge=0, le=1)


class ReflectionOutput(BaseModel):
    memories: list[CandidateMemory] = []
    diary: str = Field(min_length=1, max_length=8000)
    desires: list[str] = []


@dataclass
class ReflectResult:
    memories_written: int
    desires_written: int
    diary_written: bool
    # Quanto il modello ha proposto e quanto si è perso per strada. Senza questi numeri «0 ricordi»
    # è muto: non dice se il modello non ne ha proposti o se li abbiamo scartati noi.
    memories_offered: int = 0
    memories_wrong_kind: int = 0
    memories_over_cap: int = 0
    rejected_kinds: list[str] = field(default_factory=list)
    desires_offered: int = 0
    desires_over_cap: int = 0
