#!/usr/bin/env python3
"""Print a per-bar lane grid from score.json so it can be checked against a chart.

Usage (from the backend directory, any Python — stdlib only):

    python scripts/print_score_grid.py storage/<job>/score.json
    python scripts/print_score_grid.py score.json --start 4 --bars 12

16th-notes land on the grid. Anything further than 0.04 beats from a 16th
(eighth-note triplets, flams that were left unquantized) is listed under the
bar as "fora da grade" and marked with * in the nearest cell.

Piece names match the trainer lanes: Kick, Caixa, Chimbal, Tom A, Ride,
Tom M, Crash, Surdo.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

# Highway order used by the partitura legend.
ROWS: tuple[tuple[str, str], ...] = (
    ("kick", "Kick"),
    ("snare", "Caixa"),
    ("hihat_closed", "Chimbal"),
    ("hihat_open", "ChimbalA"),
    ("tom_high", "TomA"),
    ("ride", "Ride"),
    ("tom_mid", "TomM"),
    ("crash", "Crash"),
    ("tom_floor", "Surdo"),
)
_HEADS = ("1", "e", "&", "a")


def _cell_index(t: float) -> tuple[int, bool]:
    """Nearest 16th in the bar, and whether the note is off that grid."""
    slot = int(round(t / 0.25))
    off = abs(t - slot * 0.25) > 0.04
    if slot >= 16:
        slot = 15
    if slot < 0:
        slot = 0
    return slot, off


def format_score_grid(score: dict, start: int, bars: int | None) -> str:
    notes = score.get("notes") or []
    by_bar: dict[int, list[dict]] = defaultdict(list)
    for note in notes:
        try:
            by_bar[int(note["bar"])].append(note)
        except (KeyError, TypeError, ValueError):
            continue
    if by_bar:
        last = max(by_bar)
    else:
        last = -1
    end = last if bars is None else min(last, start + bars - 1)
    analysis = score.get("analysis") or {}
    engine = analysis.get("engine") or (score.get("meta") or {}).get("transcription") or "?"
    lines: list[str] = [
        (
            f"{score.get('title') or '(sem título)'}    "
            f"bpm {score.get('bpm')}    "
            f"{'/'.join(str(x) for x in score.get('timeSignature') or [4, 4])}    "
            f"{last + 1} compassos    {len(notes)} notas    engine={engine}"
        ),
        "",
    ]
    header = "        |" + "|".join(
        "".join(f"{h:<2}" for h in _HEADS) for _ in range(4)
    )
    if start > end:
        lines.append("(nenhuma nota nesse intervalo)")
        return "\n".join(lines)

    active = []
    for piece, _label in ROWS:
        if any(n.get("piece") == piece and start <= int(n["bar"]) <= end for n in notes):
            active.append(piece)
    label_w = 8

    for bar in range(start, end + 1):
        group = by_bar.get(bar, [])
        lines.append(f"compasso {bar}")
        if not group:
            lines.append("  (vazio)")
            lines.append("")
            continue
        lines.append(header)
        off: list[str] = []
        present = {piece for piece, _ in ROWS if any(n.get("piece") == piece for n in group)}
        for piece, label in ROWS:
            if piece not in present and piece not in active:
                continue
            cells = ["."] * 16
            for note in group:
                if note.get("piece") != piece:
                    continue
                try:
                    t = float(note["t"])
                except (TypeError, ValueError):
                    continue
                slot, is_off = _cell_index(t)
                cells[slot] = "*" if is_off else "X"
                if is_off:
                    off.append(f"{label} t={t:.3f}")
            if piece not in present:
                continue
            body = "|" + "|".join(
                "".join(f"{cells[i * 4 + k]:<2}" for k in range(4)) for i in range(4)
            )
            lines.append(f"{label:<{label_w}}{body}")
        if off:
            lines.append("  fora da grade: " + ", ".join(off))
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Imprime a grade de notas de um score.json")
    parser.add_argument("score", type=Path, help="caminho para score.json")
    parser.add_argument("--start", type=int, default=0, help="primeiro compasso (padrão 0)")
    parser.add_argument("--bars", type=int, default=None, help="quantos compassos mostrar")
    args = parser.parse_args(argv)
    if not args.score.exists():
        print(f"arquivo não encontrado: {args.score}", file=sys.stderr)
        return 1
    score = json.loads(args.score.read_text(encoding="utf-8"))
    sys.stdout.write(format_score_grid(score, args.start, args.bars))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
