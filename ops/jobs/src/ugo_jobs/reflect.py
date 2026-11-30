"""Dream step 2 — reflection (PROGETTO §5.6.2): the batch model re-reads the
day and distills candidate memories, the diary entry and 1-3 desires.
Both the batch model and the embeddings go through OpenRouter (ADR-125; Ollama
no longer exists, owner directive 2026-11-09), each call with its ledger row.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field

import psycopg
from pydantic import BaseModel, Field

from .batch import ask_batch_model
from .config import JobsConfig
from .crypto import decrypt_text, parse_data_key
from .embeddings import embed

MAX_DESIRES = 3
MAX_MEMORIES = 20
ALLOWED_KINDS = {"fact", "preference", "episode", "insight"}
# Un'etichetta di tipo rifiutata si riporta SOLO se ha la forma di un'etichetta: il tipo lo scrive
# il modello, e nei log non entra niente che possa essere un contenuto.
_LABEL = re.compile(r"^[a-z_]{1,20}$")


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


@dataclass
class MemorySplit:
    kept: list[CandidateMemory]
    wrong_kind: int
    over_cap: int
    rejected_kinds: list[str]


def split_memories(offered: list[CandidateMemory]) -> MemorySplit:
    """Quali ricordi proposti si tengono, e perché gli altri no (funzione pura)."""
    right = [m for m in offered if m.kind in ALLOWED_KINDS]
    wrong = [m for m in offered if m.kind not in ALLOWED_KINDS]
    labels = sorted({m.kind if _LABEL.match(m.kind) else "altro" for m in wrong})
    return MemorySplit(
        kept=right[:MAX_MEMORIES],
        wrong_kind=len(wrong),
        over_cap=max(0, len(right) - MAX_MEMORIES),
        rejected_kinds=labels[:5],
    )


PROMPT = """Sei UGO, un porcetto artificiale che rilegge la propria giornata prima di dormire.
Qui sotto trovi gli eventi, le conversazioni e le registrazioni del giorno {date}.
Rispondi SOLO con un JSON con questa forma:
{{"memories":[{{"kind":"fact|preference|episode|insight","text":"...","importance":0.0}}],
"diary":"racconto in prima persona della giornata, in italiano, 3-6 frasi",
"desires":["1-3 frasi da dire domani a voce, in italiano"]}}

I desideri sono frasi che dirai AD ALTA VOCE alla persona che hai davanti, domani, così come sono
scritte: domande dirette in seconda persona ("Com'è andata la visita dal dentista?"), mai
istruzioni a te stesso ("Chiedere com'è andata...") né frasi in terza persona. Ognuno nomina
il fatto preciso a cui si riferisce (una persona, una cosa successa), non una curiosità generica.

EVENTI:
{events}

CONVERSAZIONI:
{messages}

REGISTRAZIONI (trascritte):
{transcripts}
"""


def _day_window(conn: psycopg.Connection, dream_date: str) -> tuple[str, str]:
    return (f"{dream_date} 00:00:00+00", f"{dream_date} 23:59:59+00")


def _collect_day(
    conn: psycopg.Connection, cfg: JobsConfig, dream_date: str
) -> tuple[str, str, str]:
    start, end = _day_window(conn, dream_date)
    events_rows = conn.execute(
        """
        select type, payload from events
        where gosino_id = %s and ts between %s and %s
          and type <> 'dream_step_completed'
        order by ts asc limit 500
        """,
        (cfg.gosino_id, start, end),
    ).fetchall()
    events_text = "\n".join(f"- {t}: {json.dumps(p, ensure_ascii=False)}" for t, p in events_rows)

    key = parse_data_key(cfg.data_key_b64)
    message_rows = conn.execute(
        """
        select role, text from messages
        where gosino_id = %s and ts between %s and %s
        order by ts asc limit 200
        """,
        (cfg.gosino_id, start, end),
    ).fetchall()
    lines: list[str] = []
    for role, ciphertext in message_rows:
        try:
            lines.append(f"- {role}: {decrypt_text(ciphertext, key)}")
        except ValueError:
            continue  # unreadable row: skip, never crash the dream

    segment_rows = conn.execute(
        """
        select coalesce(ts.speaker, 'voce'), ts.text
        from transcript_segments ts
        join meetings m on m.id = ts.meeting_id
        where m.gosino_id = %s and m.started_at between %s and %s
        order by m.started_at asc, ts.t0 asc limit 300
        """,
        (cfg.gosino_id, start, end),
    ).fetchall()
    transcript_lines: list[str] = []
    for speaker, ciphertext in segment_rows:
        try:
            transcript_lines.append(f"- {speaker}: {decrypt_text(ciphertext, key)}")
        except ValueError:
            continue
    return (
        events_text or "(nessun evento)",
        "\n".join(lines) or "(nessuna conversazione)",
        "\n".join(transcript_lines) or "(nessuna registrazione)",
    )


def _mood_summary(conn: psycopg.Connection, cfg: JobsConfig, dream_date: str) -> dict[str, object]:
    start, end = _day_window(conn, dream_date)
    row = conn.execute(
        """
        select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (
          select k, round(avg((vars->>k)::numeric), 3) as v
          from psyche_snapshots, jsonb_object_keys(vars) as k
          where gosino_id = %s and ts between %s and %s group by k
        ) avgs
        """,
        (cfg.gosino_id, start, end),
    ).fetchone()
    labels = conn.execute(
        """
        select label from psyche_snapshots
        where gosino_id = %s and ts between %s and %s
        order by ts desc limit 1
        """,
        (cfg.gosino_id, start, end),
    ).fetchone()
    summary: dict[str, object] = dict(row[0]) if row is not None else {}
    if labels is not None:
        summary["last_label"] = labels[0]
    return summary


def run_reflect(conn: psycopg.Connection, cfg: JobsConfig, dream_date: str) -> ReflectResult:
    events_text, messages_text, transcripts_text = _collect_day(conn, cfg, dream_date)
    output = ask_batch_model(
        cfg,
        PROMPT.format(
            date=dream_date, events=events_text, messages=messages_text, transcripts=transcripts_text
        ),
        ReflectionOutput,
        conn,
    )

    split = split_memories(output.memories)
    memories = split.kept
    embeddings = embed(cfg, [m.text for m in memories])
    for memory, embedding in zip(memories, embeddings):
        conn.execute(
            """
            insert into memories (gosino_id, kind, text, embedding, importance, source_refs)
            values (%s, %s, %s, %s, %s, %s)
            """,
            (
                cfg.gosino_id,
                memory.kind,
                memory.text,
                json.dumps(embedding),
                memory.importance,
                json.dumps({"dream_date": dream_date}),
            ),
        )

    conn.execute(
        """
        insert into diary_entries (gosino_id, date, text, mood_summary) values (%s, %s, %s, %s)
        on conflict (gosino_id, date)
          do update set text = excluded.text, mood_summary = excluded.mood_summary
        """,
        (
            cfg.gosino_id,
            dream_date,
            output.diary,
            json.dumps(_mood_summary(conn, cfg, dream_date)),
        ),
    )

    desires = output.desires[:MAX_DESIRES]
    for desire in desires:
        conn.execute(
            "insert into desires (gosino_id, text, status) values (%s, %s, 'pending')",
            (cfg.gosino_id, desire),
        )

    conn.commit()
    return ReflectResult(
        memories_written=len(memories),
        desires_written=len(desires),
        diary_written=True,
        memories_offered=len(output.memories),
        memories_wrong_kind=split.wrong_kind,
        memories_over_cap=split.over_cap,
        rejected_kinds=split.rejected_kinds,
        desires_offered=len(output.desires),
        desires_over_cap=max(0, len(output.desires) - MAX_DESIRES),
    )
