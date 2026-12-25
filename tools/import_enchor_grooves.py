#!/usr/bin/env python3
"""
Automated Chorus Encore (enchor.us) Pro Drums groove importer for DrumTrainner.

Searches https://api.enchor.us/search for the 21 unique songs covering the 23
"Pegadas de Música" lessons in src/learn/modules/m0..m8.ts, downloads ONLY
notes.mid / notes.chart and song.ini (using HTTP Range requests on .sng
packages so multi-megabyte audio stems are never downloaded or stored),
parses Expert Pro Drums (with full cymbal/tom marker & disco-flip support),
selects the exact requested section/groove, detects binary vs. ternary
subdivision, assigns biomechanical R/L sticking, writes:

  - src/learn/data/enchorPegadas.json
  - tools/enchor_import_report.md

Pure Python 3 standard library (no external pip dependencies).
"""

from __future__ import annotations

import argparse
import dataclasses
import json
import math
import os
import re
import shutil
import struct
import sys
import time
import urllib.error
import urllib.request
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

ENCHOR_API = "https://api.enchor.us/search"
ENCHOR_FILES = "https://files.enchor.us"
USER_AGENT = "DrumTrainner-EnchorGrooveImporter/1.0"
DEFAULT_CACHE_DIR = Path("/tmp/enchor_cache")
REPO_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_JSON = REPO_ROOT / "src/learn/data/enchorPegadas.json"
OUTPUT_REPORT = REPO_ROOT / "tools/enchor_import_report.md"


# ---------------------------------------------------------------------------
# 1. Complete Inventory of the 23 "Pegadas de Música"
# ---------------------------------------------------------------------------

@dataclasses.dataclass(frozen=True)
class PegadaSpec:
    id: str
    module: str
    title: str
    song_key: str
    song: str
    artist: str
    queries: Tuple[str, ...]
    section_kind: str  # "intro" | "groove" | "verse" | "chorus" | "verse_chorus"
    section_hints: Tuple[str, ...]
    bars: int
    expected_meter: Tuple[int, int]
    expected_bpm: int
    bpm_tolerance: Tuple[int, int]  # acceptable (min_bpm, max_bpm)
    duration_range_sec: Tuple[int, int]
    notes: str = ""
    prefer_open_hat: bool = False
    prefer_double_kick: bool = False


PEGADA_SPECS: Tuple[PegadaSpec, ...] = (
    PegadaSpec(
        id="pegada-we-will-rock-you",
        module="m0",
        title="Pegada de Música: We Will Rock You — batida de palmas no kit",
        song_key="queen__we_will_rock_you",
        song="We Will Rock You",
        artist="Queen",
        queries=("We Will Rock You Queen",),
        section_kind="groove",
        section_hints=("intro", "verse", "main", "stomp"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=81,
        bpm_tolerance=(72, 92),
        duration_range_sec=(105, 165),
        notes="Stomp-stomp-clap (kick-kick-snare) iconic beat",
    ),
    PegadaSpec(
        id="pegada-seven-nation-army",
        module="m0",
        title="Pegada de Música: Seven Nation Army — bumbo marchado",
        song_key="white_stripes__seven_nation_army",
        song="Seven Nation Army",
        artist="The White Stripes",
        queries=("Seven Nation Army The White Stripes", "Seven Nation Army White Stripes"),
        section_kind="verse_chorus",
        section_hints=("verse", "chorus"),
        bars=4,
        expected_meter=(4, 4),
        expected_bpm=124,
        bpm_tolerance=(114, 134),
        duration_range_sec=(210, 260),
        notes="2 bars marched verse (kick/floor tom) + 2 bars chorus backbeat",
    ),
    PegadaSpec(
        id="pegada-billie-jean",
        module="m1",
        title="Pegada de Música: Billie Jean — groove principal",
        song_key="michael_jackson__billie_jean",
        song="Billie Jean",
        artist="Michael Jackson",
        queries=("Billie Jean Michael Jackson",),
        section_kind="groove",
        section_hints=("intro", "verse", "main", "groove"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=117,
        bpm_tolerance=(110, 124),
        duration_range_sec=(260, 320),
        notes="Tight closed-hat 8ths, kick on 1 & 3, snare on 2 & 4",
    ),
    PegadaSpec(
        id="pegada-back-in-black",
        module="m1",
        title="Pegada de Música: Back in Black — levada",
        song_key="acdc__back_in_black",
        song="Back in Black",
        artist="AC/DC",
        queries=("Back in Black AC/DC", "Back in Black ACDC"),
        section_kind="groove",
        section_hints=("verse", "main_riff", "intro", "riff", "chorus"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=94,
        bpm_tolerance=(86, 102),
        duration_range_sec=(235, 285),
        notes="Phil Rudd main rock groove",
    ),
    PegadaSpec(
        id="pegada-teen-spirit-entrada",
        module="m2",
        title="Pegada de Música: Smells Like Teen Spirit — entrada",
        song_key="nirvana__smells_like_teen_spirit",
        song="Smells Like Teen Spirit",
        artist="Nirvana",
        queries=("Smells Like Teen Spirit Nirvana",),
        section_kind="intro",
        section_hints=("intro", "drum_intro", "main_riff"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=117,
        bpm_tolerance=(110, 126),
        duration_range_sec=(260, 330),
        notes="Dave Grohl iconic 2-bar drum entrance",
    ),
    PegadaSpec(
        id="pegada-teen-spirit-levada",
        module="m2",
        title="Pegada de Música: Smells Like Teen Spirit — levada principal",
        song_key="nirvana__smells_like_teen_spirit",
        song="Smells Like Teen Spirit",
        artist="Nirvana",
        queries=("Smells Like Teen Spirit Nirvana",),
        section_kind="chorus",
        section_hints=("chorus", "main_riff", "loud", "heavy"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=117,
        bpm_tolerance=(110, 126),
        duration_range_sec=(260, 330),
        notes="Main heavy chorus / riff groove",
        prefer_open_hat=True,
    ),
    PegadaSpec(
        id="pegada-creep",
        module="m2",
        title="Pegada de Música: Creep — verso calmo, refrão explosivo",
        song_key="radiohead__creep",
        song="Creep",
        artist="Radiohead",
        queries=("Creep Radiohead",),
        section_kind="verse_chorus",
        section_hints=("verse", "chorus"),
        bars=4,
        expected_meter=(4, 4),
        expected_bpm=92,
        bpm_tolerance=(84, 102),
        duration_range_sec=(215, 265),
        notes="2 bars calm verse + 2 bars explosive chorus",
    ),
    PegadaSpec(
        id="pegada-enter-sandman",
        module="m2",
        title="Pegada de Música: Enter Sandman — entrada nos tons",
        song_key="metallica__enter_sandman",
        song="Enter Sandman",
        artist="Metallica",
        queries=("Enter Sandman Metallica",),
        section_kind="intro",
        section_hints=("intro", "build", "toms"),
        bars=4,
        expected_meter=(4, 4),
        expected_bpm=123,
        bpm_tolerance=(115, 132),
        duration_range_sec=(300, 365),
        notes="Lars Ulrich tom-heavy intro pattern",
    ),
    PegadaSpec(
        id="pegada-walk-this-way",
        module="m3",
        title="Pegada de Música: Walk This Way — intro",
        song_key="aerosmith__walk_this_way",
        song="Walk This Way",
        artist="Aerosmith",
        queries=("Walk This Way Aerosmith",),
        section_kind="intro",
        section_hints=("intro", "drum_intro", "main_riff"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=109,
        bpm_tolerance=(100, 118),
        duration_range_sec=(195, 250),
        notes="Joey Kramer famous 2-bar drum intro",
    ),
    PegadaSpec(
        id="pegada-everlong",
        module="m3",
        title="Pegada de Música: Everlong — resistência",
        song_key="foo_fighters__everlong",
        song="Everlong",
        artist="Foo Fighters",
        queries=("Everlong Foo Fighters",),
        section_kind="verse",
        section_hints=("verse", "intro", "main"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=158,
        bpm_tolerance=(148, 168),
        duration_range_sec=(225, 280),
        notes="Fast 16th-note endurance hi-hat groove",
    ),
    PegadaSpec(
        id="pegada-you-could-be-mine",
        module="m4",
        title="Pegada de Música: You Could Be Mine — entrada",
        song_key="gnr__you_could_be_mine",
        song="You Could Be Mine",
        artist="Guns N' Roses",
        queries=("You Could Be Mine Guns N' Roses", "You Could Be Mine Guns N Roses"),
        section_kind="intro",
        section_hints=("intro", "drum_intro"),
        bars=4,
        expected_meter=(4, 4),
        expected_bpm=152,
        bpm_tolerance=(140, 166),
        duration_range_sec=(310, 385),
        notes="Matt Sorum iconic drum intro",
    ),
    PegadaSpec(
        id="pegada-come-together",
        module="m4",
        title="Pegada de Música: Come Together — tons e chimbal",
        song_key="beatles__come_together",
        song="Come Together",
        artist="The Beatles",
        queries=("Come Together The Beatles", "Come Together Beatles"),
        section_kind="intro",
        section_hints=("intro", "main_riff", "verse"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=82,
        bpm_tolerance=(74, 92),
        duration_range_sec=(235, 285),
        notes="Ringo Starr signature hi-hat & tom-run groove",
    ),
    PegadaSpec(
        id="pegada-sunday-bloody-sunday",
        module="m4",
        title="Pegada de Música: Sunday Bloody Sunday — marcha",
        song_key="u2__sunday_bloody_sunday",
        song="Sunday Bloody Sunday",
        artist="U2",
        queries=("Sunday Bloody Sunday U2",),
        section_kind="intro",
        section_hints=("intro", "drum_intro", "verse"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=102,
        bpm_tolerance=(94, 112),
        duration_range_sec=(250, 310),
        notes="Larry Mullen Jr. military snare march",
    ),
    PegadaSpec(
        id="pegada-superstition",
        module="m5",
        title="Pegada de Música: Superstition — funk",
        song_key="stevie_wonder__superstition",
        song="Superstition",
        artist="Stevie Wonder",
        queries=("Superstition Stevie Wonder",),
        section_kind="groove",
        section_hints=("intro", "verse", "main"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=101,
        bpm_tolerance=(94, 108),
        duration_range_sec=(220, 295),
        notes="Stevie Wonder funky four-on-the-floor groove",
    ),
    PegadaSpec(
        id="pegada-rosanna",
        module="m5",
        title="Pegada de Música: Rosanna — half-time shuffle",
        song_key="toto__rosanna",
        song="Rosanna",
        artist="Toto",
        queries=("Rosanna Toto",),
        section_kind="groove",
        section_hints=("intro", "verse"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=86,
        bpm_tolerance=(76, 178),  # charts may be charted at ~86 BPM (4/4 triplets) or ~172 BPM
        duration_range_sec=(240, 360),
        notes="Jeff Porcaro half-time shuffle with ghost notes",
    ),
    PegadaSpec(
        id="pegada-three-little-birds",
        module="m5",
        title="Pegada de Música: Three Little Birds — one-drop",
        song_key="bob_marley__three_little_birds",
        song="Three Little Birds",
        artist="Bob Marley",
        queries=("Three Little Birds Bob Marley", "Three Little Birds"),
        section_kind="groove",
        section_hints=("chorus", "verse", "intro", "main"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=74,
        bpm_tolerance=(68, 155),
        duration_range_sec=(160, 215),
        notes="Carlton Barrett reggae one-drop groove",
    ),
    PegadaSpec(
        id="pegada-chop-suey-entrada",
        module="m6",
        title="Pegada de Música: Chop Suey! — entrada e ataque",
        song_key="soad__chop_suey",
        song="Chop Suey!",
        artist="System of a Down",
        queries=("Chop Suey System of a Down", "Chop Suey! System of a Down"),
        section_kind="intro",
        section_hints=("drums_enter", "intro", "build", "main_riff"),
        bars=4,
        expected_meter=(4, 4),
        expected_bpm=127,
        bpm_tolerance=(116, 138),
        duration_range_sec=(190, 235),
        notes="John Dolmayan intro entrance & tom attack",
    ),
    PegadaSpec(
        id="pegada-chop-suey-verso",
        module="m7",
        title="Pegada de Música: Chop Suey! — groove do verso",
        song_key="soad__chop_suey",
        song="Chop Suey!",
        artist="System of a Down",
        queries=("Chop Suey System of a Down", "Chop Suey! System of a Down"),
        section_kind="verse",
        section_hints=("verse", "verse_1", "verse 1"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=127,
        bpm_tolerance=(116, 138),
        duration_range_sec=(190, 235),
        notes="Verse gallop groove",
        prefer_open_hat=True,
    ),
    PegadaSpec(
        id="pegada-50-ways",
        module="m7",
        title="Pegada de Música: 50 Ways to Leave Your Lover — marcha",
        song_key="paul_simon__50_ways",
        song="50 Ways to Leave Your Lover",
        artist="Paul Simon",
        queries=("50 Ways to Leave Your Lover Paul Simon", "50 Ways to Leave Your Lover"),
        section_kind="intro",
        section_hints=("intro", "drum_intro", "verse"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=102,
        bpm_tolerance=(94, 112),
        duration_range_sec=(190, 255),
        notes="Steve Gadd linear march groove",
    ),
    PegadaSpec(
        id="pegada-take-five",
        module="m8",
        title="Pegada de Música: Take Five — 5/4",
        song_key="dave_brubeck__take_five",
        song="Take Five",
        artist="The Dave Brubeck Quartet",
        queries=("Take Five Dave Brubeck", "Take Five Brubeck"),
        section_kind="groove",
        section_hints=("intro", "main", "verse", "head", "theme"),
        bars=2,
        expected_meter=(5, 4),
        expected_bpm=170,
        bpm_tolerance=(150, 190),
        duration_range_sec=(280, 360),
        notes="Joe Morello 5/4 swing ride groove",
    ),
    PegadaSpec(
        id="pegada-money",
        module="m8",
        title="Pegada de Música: Money — 7/4",
        song_key="pink_floyd__money",
        song="Money",
        artist="Pink Floyd",
        queries=("Money Pink Floyd",),
        section_kind="groove",
        section_hints=("verse", "intro", "main_riff", "riff"),
        bars=2,
        expected_meter=(7, 4),
        expected_bpm=124,
        bpm_tolerance=(112, 136),
        duration_range_sec=(330, 420),
        notes="Nick Mason 7/4 groove",
    ),
    PegadaSpec(
        id="pegada-painkiller",
        module="m8",
        title="Pegada de Música: Painkiller — entrada",
        song_key="judas_priest__painkiller",
        song="Painkiller",
        artist="Judas Priest",
        queries=("Painkiller Judas Priest",),
        section_kind="intro",
        section_hints=("intro", "drum_intro", "drum_solo"),
        bars=4,
        expected_meter=(4, 4),
        expected_bpm=103,
        bpm_tolerance=(94, 220),
        duration_range_sec=(330, 400),
        notes="Scott Travis iconic double-kick intro",
        prefer_double_kick=True,
    ),
    PegadaSpec(
        id="pegada-eagle-fly-free",
        module="m8",
        title="Pegada de Música: Eagle Fly Free — power metal",
        song_key="helloween__eagle_fly_free",
        song="Eagle Fly Free",
        artist="Helloween",
        queries=("Eagle Fly Free Helloween",),
        section_kind="groove",
        section_hints=("verse", "chorus", "main_riff", "intro"),
        bars=2,
        expected_meter=(4, 4),
        expected_bpm=168,
        bpm_tolerance=(154, 184),
        duration_range_sec=(280, 360),
        notes="Ingo Schwichtenberg power metal double-kick groove",
        prefer_double_kick=True,
    ),
)


# ---------------------------------------------------------------------------
# 2. Enchor API Search & Candidate Selection
# ---------------------------------------------------------------------------

REJECT_TITLE_RE = re.compile(
    r"\b(2x|2x\s*bass|double\s*bass\s*pedal|live|cover|remix|acoustic|karaoke|8-?bit|midi|mashup|parody|instrumental|tribute|demo|radio\s*edit|remaster\s*live|unplugged|medley)\b",
    re.IGNORECASE,
)

OFFICIAL_CHARTER_RE = re.compile(
    r"\b(harmonix|rock\s*band|rb[1234]|rbn|neversoft|guitar\s*hero|gh[345]|ghwt|ghm|ghvh|c3|tb:\s*rb|the\s*beatles)\b",
    re.IGNORECASE,
)


def norm_text(s: str) -> str:
    s = re.sub(r"<[^>]+>", "", s or "")
    s = re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()
    return s


def enchor_search(query: str, per_page: int = 25) -> List[Dict[str, Any]]:
    payload = json.dumps(
        {
            "search": query.strip(),
            "instrument": "drums",
            "drumsReviewed": False,
            "page": 1,
            "per_page": per_page,
            "source": "api",
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        ENCHOR_API,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "User-Agent": USER_AGENT,
        },
        method="POST",
    )
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                body = json.loads(resp.read().decode("utf-8"))
                return list(body.get("data") or [])
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt < 2:
                time.sleep(2.5 * (attempt + 1))
                continue
            raise
        except Exception:
            if attempt < 2:
                time.sleep(1.5)
                continue
            raise
    return []


def has_pro_drums(item: Dict[str, Any]) -> bool:
    notes_data = item.get("notesData") or {}
    # Enchor drumType: 0 = 4-lane (non-pro), 1 = Pro Drums, 2 = 5-lane
    if notes_data.get("drumType") == 1:
        return True
    if item.get("pro_drums") is True:
        return True
    if isinstance(item.get("diff_drums_real"), (int, float)) and item["diff_drums_real"] >= 0:
        return True
    return False


def expert_drum_note_count(item: Dict[str, Any]) -> int:
    notes_data = item.get("notesData") or {}
    for entry in notes_data.get("noteCounts") or []:
        if entry.get("instrument") == "drums" and entry.get("difficulty") == "expert":
            return int(entry.get("count") or 0)
    return 0


def score_candidate(item: Dict[str, Any], spec: PegadaSpec) -> Tuple[float, str]:
    """Return (score, reason). Negative score means rejected."""
    name = str(item.get("name") or "")
    artist = str(item.get("artist") or "")
    charter = str(item.get("charter") or "")
    notes_data = item.get("notesData") or {}
    md5 = str(item.get("md5") or "").strip().lower()
    if not re.fullmatch(r"[a-f0-9]{32}", md5):
        return -1000.0, "invalid md5"

    if not has_pro_drums(item):
        return -900.0, "no pro drums"

    exp_notes = expert_drum_note_count(item)
    if exp_notes < 30:
        return -850.0, f"too few expert notes ({exp_notes})"

    norm_name = norm_text(name)
    norm_artist = norm_text(artist)
    want_name = norm_text(spec.song)
    want_artist = norm_text(spec.artist)

    # Check title similarity (exact containment or strong bidirectional word overlap)
    if want_name not in norm_name and norm_name not in want_name:
        want_words = set(want_name.split())
        got_words = set(norm_name.split())
        overlap_want = len(want_words & got_words) / max(1, len(want_words))
        overlap_got = len(want_words & got_words) / max(1, len(got_words))
        if overlap_want < 0.85 or overlap_got < 0.65:
            return -800.0, f"title mismatch ({name})"

    # Check artist similarity using whole-word tokens (>= 2 chars, ignoring stop words)
    got_artist_words = set(norm_artist.split())
    artist_tokens = [w for w in want_artist.split() if len(w) >= 2 and w not in ("the", "and", "of")]
    if artist_tokens:
        artist_hits = sum(1 for w in artist_tokens if w in got_artist_words)
        needed_hits = max(1, math.ceil(len(artist_tokens) * 0.6))
        if artist_hits < needed_hits:
            return -750.0, f"artist mismatch ({artist})"

    # Reject 2x bass pedal variants, covers, remixes, live versions
    if REJECT_TITLE_RE.search(name):
        return -700.0, f"rejected title variant ({name})"
    if not spec.prefer_double_kick and notes_data.get("has2xKick") is True:
        # Many RB3 customs include an optional 2x kick track (MIDI 95) inside a standard chart;
        # only reject if explicitly labeled 2x in title/charter, otherwise slightly penalize.
        if re.search(r"\b2x\b", charter, re.IGNORECASE):
            return -650.0, f"2x-only charter ({charter})"

    score = 100.0
    if norm_name == want_name:
        score += 40.0
    if want_artist == norm_artist or all(w in norm_artist for w in artist_tokens):
        score += 30.0

    # Charter reputation / official rips
    if OFFICIAL_CHARTER_RE.search(charter) or OFFICIAL_CHARTER_RE.search(str(item.get("icon") or "")):
        score += 65.0
    if item.get("drumsReviewed") is True:
        score += 20.0
    if notes_data.get("drumType") == 1:
        score += 25.0
    if item.get("pro_drums") is True:
        score += 10.0

    # Duration sanity against studio recording
    length_ms = item.get("song_length")
    if isinstance(length_ms, (int, float)) and length_ms > 0:
        sec = length_ms / 1000.0
        lo, hi = spec.duration_range_sec
        if lo <= sec <= hi:
            score += 25.0
        elif lo * 0.8 <= sec <= hi * 1.25:
            score += 5.0
        else:
            score -= 40.0

    # Tempo markers indicate genuine tempo-mapped chart
    tempo_cnt = int(notes_data.get("tempoMarkerCount") or 0)
    if tempo_cnt >= 2:
        score += 8.0

    # Mild penalty if chartIssues exist
    issues = notes_data.get("chartIssues") or []
    if issues:
        score -= min(25.0, 5.0 * len(issues))

    # Avoid 2x-only kick unless song actually needs double kick
    if notes_data.get("has2xKick") is True:
        score += 12.0 if spec.prefer_double_kick else -8.0

    # Prefer charts with reasonable note density
    score += min(10.0, exp_notes / 400.0)
    return score, "ok"


def find_best_chart(spec: PegadaSpec) -> Tuple[Optional[Dict[str, Any]], List[Dict[str, Any]], Optional[str]]:
    seen: Dict[str, Dict[str, Any]] = {}
    for q in spec.queries:
        results = enchor_search(q, per_page=25)
        for item in results:
            md5 = str(item.get("md5") or "").strip().lower()
            if md5 and md5 not in seen:
                seen[md5] = item
        if seen:
            # Check if we already have a strong candidate
            scored_now = [score_candidate(it, spec)[0] for it in seen.values()]
            if scored_now and max(scored_now) >= 160.0:
                break
        time.sleep(0.25)

    ranked: List[Tuple[float, Dict[str, Any]]] = []
    rejected_variants: List[str] = []
    for item in seen.values():
        sc, reason = score_candidate(item, spec)
        if sc > 0:
            ranked.append((sc, item))
        elif reason.startswith("rejected title variant"):
            rejected_variants.append(f"{item.get('name')} ({item.get('charter')})")
    ranked.sort(key=lambda pair: pair[0], reverse=True)
    miss_note: Optional[str] = None
    if not ranked and rejected_variants:
        miss_note = (
            f"Apenas versão não-estúdio encontrada no Chorus Encore "
            f"({', '.join(rejected_variants[:2])}) — ignorada conforme regra de evitar live/cover/remix/2x"
        )
    return (ranked[0][1] if ranked else None), [it for _, it in ranked[:5]], miss_note


# ---------------------------------------------------------------------------
# 3. SNG / ZIP Downloader (Extracts ONLY notes.mid / notes.chart + song.ini)
# ---------------------------------------------------------------------------

def sng_url(md5: str, encoder_version: int, skip_video: bool) -> str:
    prefix = f"charts/v{encoder_version}/" if encoder_version and encoder_version > 0 else ""
    suffix = "_novideo" if skip_video else ""
    return f"{ENCHOR_FILES}/{prefix}{md5}{suffix}.sng"


def parse_sng_header(buf: bytes) -> Tuple[Optional[Dict[str, Any]], Optional[int]]:
    """
    Returns (parsed_header, needed_bytes).
    If truncated, returns (None, needed_bytes).
    """
    if len(buf) < 34:
        return None, 4096
    if buf[:6] != b"SNGPKG":
        raise ValueError("Not a valid SNGPKG container")
    version = struct.unpack_from("<I", buf, 6)[0]
    if version != 1:
        raise ValueError(f"Unsupported SNG version {version}")
    mask = buf[10:26]
    meta_len = struct.unpack_from("<Q", buf, 26)[0]
    meta_end = 34 + meta_len
    if meta_end + 8 > len(buf):
        return None, meta_end + 4096

    meta_count = struct.unpack_from("<Q", buf, 34)[0]
    pos = 42
    metadata: Dict[str, str] = {}
    for _ in range(meta_count):
        klen = struct.unpack_from("<i", buf, pos)[0]
        pos += 4
        key = buf[pos : pos + klen].decode("utf-8", "replace")
        pos += klen
        vlen = struct.unpack_from("<i", buf, pos)[0]
        pos += 4
        val = buf[pos : pos + vlen].decode("utf-8", "replace")
        pos += vlen
        metadata[key] = val

    index_len = struct.unpack_from("<Q", buf, meta_end)[0]
    index_end = meta_end + 8 + index_len
    if index_end > len(buf):
        return None, index_end

    file_count = struct.unpack_from("<Q", buf, meta_end + 8)[0]
    pos = meta_end + 16
    entries: List[Dict[str, Any]] = []
    for _ in range(file_count):
        nlen = buf[pos]
        pos += 1
        name = buf[pos : pos + nlen].decode("utf-8", "replace")
        pos += nlen
        size, offset = struct.unpack_from("<QQ", buf, pos)
        pos += 16
        entries.append({"name": name, "size": size, "offset": offset})

    return {"mask": mask, "metadata": metadata, "entries": entries}, None


def unmask_sng_bytes(raw: bytes, mask: bytes) -> bytes:
    out = bytearray(len(raw))
    m = mask
    for i, b in enumerate(raw):
        out[i] = b ^ m[i & 15] ^ (i & 0xFF)
    return bytes(out)


def fetch_range(url: str, start: int, end_inclusive: int) -> Tuple[int, bytes]:
    req = urllib.request.Request(
        url,
        headers={
            "Range": f"bytes={start}-{end_inclusive}",
            "User-Agent": USER_AGENT,
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.status, resp.read()


def download_chart_only(item: Dict[str, Any], cache_dir: Path) -> Dict[str, Path]:
    """
    Download ONLY notes.mid / notes.chart and song.ini into cache_dir/<md5>/.
    Audio files (.ogg/.opus/.mp3/.wav) are never written to disk.
    """
    md5 = str(item["md5"]).strip().lower()
    enc = int(item.get("encoderVersion") or 0)
    has_video = bool(item.get("hasVideoBackground"))
    dest = cache_dir / md5
    dest.mkdir(parents=True, exist_ok=True)

    # Reuse cache if already extracted
    existing: Dict[str, Path] = {}
    for fname in ("notes.mid", "notes.chart", "song.ini"):
        p = dest / fname
        if p.exists() and p.stat().st_size > 0:
            existing[fname] = p
    if "notes.mid" in existing or "notes.chart" in existing:
        return existing

    urls = [sng_url(md5, enc, has_video)]
    if has_video:
        urls.append(sng_url(md5, enc, False))

    last_err: Optional[Exception] = None
    for url in urls:
        try:
            # 1. Fetch header prefix
            prefix_end = 32767
            header = None
            prefix_buf = b""
            full_container: Optional[bytes] = None
            for _ in range(4):
                status, data = fetch_range(url, 0, prefix_end)
                prefix_buf = data
                if status == 200:
                    full_container = data
                header, needed = parse_sng_header(prefix_buf)
                if header is not None:
                    break
                if needed is None:
                    break
                prefix_end = max(prefix_end * 2, needed + 1024)
            if header is None:
                raise RuntimeError("Could not parse SNG header")

            mask: bytes = header["mask"]
            metadata: Dict[str, str] = header["metadata"]
            entries: List[Dict[str, Any]] = header["entries"]

            # Always write song.ini from SNG metadata
            if metadata:
                ini_lines = ["[song]"] + [f"{k.strip().lower()} = {v.strip()}" for k, v in metadata.items() if k.strip()]
                (dest / "song.ini").write_text("\n".join(ini_lines) + "\n", encoding="utf-8")
                existing["song.ini"] = dest / "song.ini"

            # Extract ONLY chart/midi/ini entries (skip all audio/images/video)
            wanted_names = {"notes.mid", "notes.chart", "song.ini"}
            for entry in entries:
                base = os.path.basename(entry["name"]).lower()
                if base not in wanted_names:
                    continue
                size = int(entry["size"])
                offset = int(entry["offset"])
                if size <= 0 or size > 25_000_000:
                    continue
                if full_container is not None:
                    raw = full_container[offset : offset + size]
                elif offset + size <= len(prefix_buf):
                    raw = prefix_buf[offset : offset + size]
                else:
                    _, raw = fetch_range(url, offset, offset + size - 1)
                unmasked = unmask_sng_bytes(raw, mask)
                out_path = dest / base
                out_path.write_bytes(unmasked)
                existing[base] = out_path

            if "notes.mid" in existing or "notes.chart" in existing:
                return existing
            raise RuntimeError("SNG package contained neither notes.mid nor notes.chart")
        except Exception as exc:
            last_err = exc
            continue

    raise RuntimeError(f"Failed to download chart {md5}: {last_err}")


# ---------------------------------------------------------------------------
# 4. Pro Drums Parsers (MIDI notes.mid + Moonscraper notes.chart)
# ---------------------------------------------------------------------------

@dataclasses.dataclass
class TempoPoint:
    tick: int
    bpm: float


@dataclasses.dataclass
class TimeSigPoint:
    tick: int
    numerator: int
    denominator: int


@dataclasses.dataclass
class SectionEvent:
    tick: int
    name: str


@dataclasses.dataclass
class DrumHit:
    tick: int
    lane: str  # canonical app LaneId: kick, snare, hihat, tom_a, tom_m, surdo, ride, crash
    velocity: int = 100
    open_hat: bool = False
    pedal_hat: bool = False
    accent: bool = False
    ghost: bool = False


@dataclasses.dataclass
class ParsedChart:
    source_format: str  # "mid" | "chart"
    resolution: int
    tempos: List[TempoPoint]
    time_sigs: List[TimeSigPoint]
    sections: List[SectionEvent]
    hits: List[DrumHit]
    pro_markers_found: bool
    has_2x_kick: bool


def clean_section_name(raw: str) -> str:
    s = raw.strip().strip('"').strip("'")
    s = re.sub(r"^\[?(?:section|prc_)\s*", "", s, flags=re.IGNORECASE)
    s = s.rstrip("]").strip()
    s = s.replace("_", " ")
    s = re.sub(r"\s+", " ", s).strip()
    return s


# --- 4A. Standard MIDI File Parser ---

def read_vlq(data: bytes, pos: int) -> Tuple[int, int]:
    val = 0
    while True:
        b = data[pos]
        pos += 1
        val = (val << 7) | (b & 0x7F)
        if not (b & 0x80):
            return val, pos


def parse_midi_tracks(data: bytes) -> Tuple[int, List[List[Tuple[int, str, Any]]]]:
    if data[:4] != b"MThd":
        raise ValueError("Invalid MIDI header")
    hdr_len = struct.unpack_from(">I", data, 4)[0]
    _fmt, ntracks, division = struct.unpack_from(">HHH", data, 8)
    if division & 0x8000:
        raise ValueError("SMPTE MIDI timing not supported")
    ppq = division
    pos = 8 + hdr_len
    tracks: List[List[Tuple[int, str, Any]]] = []

    for _ in range(ntracks):
        if pos + 8 > len(data) or data[pos : pos + 4] != b"MTrk":
            break
        tlen = struct.unpack_from(">I", data, pos + 4)[0]
        pos += 8
        end = min(len(data), pos + tlen)
        tick = 0
        running = 0
        events: List[Tuple[int, str, Any]] = []
        while pos < end:
            delta, pos = read_vlq(data, pos)
            tick += delta
            if pos >= end:
                break
            status = data[pos]
            if status < 0x80:
                status = running
            else:
                pos += 1
                if status < 0xF0:
                    running = status
            if status == 0xFF:
                if pos >= end:
                    break
                meta_type = data[pos]
                pos += 1
                mlen, pos = read_vlq(data, pos)
                payload = data[pos : pos + mlen]
                pos += mlen
                events.append((tick, "meta", (meta_type, payload)))
            elif status in (0xF0, 0xF7):
                slen, pos = read_vlq(data, pos)
                pos += slen
            else:
                cmd = status & 0xF0
                if cmd in (0xC0, 0xD0):
                    d1 = data[pos]
                    pos += 1
                    events.append((tick, "chan", (cmd, status & 0x0F, d1, 0)))
                else:
                    d1 = data[pos]
                    d2 = data[pos + 1] if pos + 1 < end else 0
                    pos += 2
                    events.append((tick, "chan", (cmd, status & 0x0F, d1, d2)))
        tracks.append(events)
        pos = end
    return ppq, tracks


def parse_pro_drums_midi(path: Path, include_2x_kick: bool = False) -> ParsedChart:
    data = path.read_bytes()
    ppq, tracks = parse_midi_tracks(data)
    tempos: List[TempoPoint] = []
    time_sigs: List[TimeSigPoint] = []
    sections: List[SectionEvent] = []
    drums_track: Optional[List[Tuple[int, str, Any]]] = None

    for idx, trk in enumerate(tracks):
        name = ""
        for tick, kind, val in trk:
            if kind == "meta":
                mtype, payload = val
                if mtype == 0x03 and not name:
                    name = payload.decode("latin-1", "replace").strip()
                elif mtype == 0x51 and len(payload) == 3:
                    us_per_q = (payload[0] << 16) | (payload[1] << 8) | payload[2]
                    if us_per_q > 0:
                        tempos.append(TempoPoint(tick, 60_000_000.0 / us_per_q))
                elif mtype == 0x58 and len(payload) >= 2:
                    num = payload[0]
                    den = 1 << payload[1]
                    if num > 0 and den > 0:
                        time_sigs.append(TimeSigPoint(tick, num, den))
                elif mtype == 0x01:
                    text = payload.decode("latin-1", "replace").strip()
                    if re.match(r"^\[?(section\s+|prc_)", text, re.IGNORECASE):
                        sec = clean_section_name(text)
                        if sec:
                            sections.append(SectionEvent(tick, sec))
        upper_name = name.upper()
        if upper_name in ("PART DRUMS", "PART DRUM", "DRUMS"):
            drums_track = trk

    if not tempos:
        tempos = [TempoPoint(0, 120.0)]
    if not time_sigs:
        time_sigs = [TimeSigPoint(0, 4, 4)]

    if drums_track is None:
        raise ValueError("MIDI has no PART DRUMS track")

    # Collect tom marker intervals (110=yellow, 111=blue, 112=green) and disco flip spans
    tom_open: Dict[int, int] = {}
    tom_spans: Dict[int, List[Tuple[int, int]]] = {110: [], 111: [], 112: []}
    disco_flip_events: List[Tuple[int, bool]] = []
    raw_notes: List[Tuple[int, int, int]] = []  # (tick, note_num, vel)
    has_2x = False

    for tick, kind, val in drums_track:
        if kind == "meta" and val[0] == 0x01:
            txt = val[1].decode("latin-1", "replace").strip().lower()
            if re.search(r"mix\s+3\s+drums\d+", txt):
                is_disco = bool(re.search(r"mix\s+3\s+drums\d+d\b", txt)) and "noflip" not in txt
                disco_flip_events.append((tick, is_disco))
        elif kind == "chan":
            cmd, _ch, note, vel = val
            is_on = cmd == 0x90 and vel > 0
            is_off = cmd == 0x80 or (cmd == 0x90 and vel == 0)
            if note in (110, 111, 112):
                if is_on:
                    if note not in tom_open:
                        tom_open[note] = tick
                elif is_off:
                    start = tom_open.pop(note, None)
                    if start is not None:
                        tom_spans[note].append((start, max(start + 1, tick)))
            elif is_on:
                if note == 95:
                    has_2x = True
                    if include_2x_kick:
                        raw_notes.append((tick, 96, vel))
                elif 96 <= note <= 100:
                    raw_notes.append((tick, note, vel))

    # Close any unclosed tom markers
    for note, start in tom_open.items():
        tom_spans[note].append((start, start + ppq))

    pro_markers_found = any(len(spans) > 0 for spans in tom_spans.values())

    def tom_active(marker: int, tick: int) -> bool:
        for s, e in tom_spans[marker]:
            if s - 2 <= tick < e:
                return True
        return False

    disco_flip_events.sort(key=lambda pair: pair[0])

    def disco_flipped_at(tick: int) -> bool:
        state = False
        for t, fl in disco_flip_events:
            if t <= tick:
                state = fl
            else:
                break
        return state

    hits: List[DrumHit] = []
    for tick, note, vel in raw_notes:
        flipped = disco_flipped_at(tick)
        # Apply Rock Band disco flip (swaps Red 97 and Yellow Cymbal 98)
        if flipped and note == 97:
            lane = "hihat"
        elif flipped and note == 98 and not tom_active(110, tick):
            lane = "snare"
        elif note == 96:
            lane = "kick"
        elif note == 97:
            lane = "snare"
        elif note == 98:
            lane = "tom_a" if tom_active(110, tick) else "hihat"
        elif note == 99:
            lane = "tom_m" if tom_active(111, tick) else "ride"
        elif note == 100:
            lane = "surdo" if tom_active(112, tick) else "crash"
        else:
            continue

        # Rock Band 3+ dynamics: vel == 1 -> ghost, vel >= 120 -> accent
        ghost = vel <= 25 and lane in ("snare", "hihat")
        accent = vel >= 120
        norm_vel = 44 if ghost else (122 if accent else max(72, min(118, vel if vel >= 40 else 104)))
        hits.append(DrumHit(tick=tick, lane=lane, velocity=norm_vel, accent=accent, ghost=ghost))

    tempos.sort(key=lambda t: t.tick)
    time_sigs.sort(key=lambda t: t.tick)
    sections.sort(key=lambda s: s.tick)
    hits.sort(key=lambda h: (h.tick, h.lane))

    return ParsedChart(
        source_format="mid",
        resolution=ppq,
        tempos=tempos,
        time_sigs=time_sigs,
        sections=sections,
        hits=hits,
        pro_markers_found=pro_markers_found,
        has_2x_kick=has_2x,
    )


# --- 4B. Moonscraper .chart Parser ---

def parse_pro_drums_chart(path: Path, include_2x_kick: bool = False) -> ParsedChart:
    text = path.read_text(encoding="utf-8", errors="replace").lstrip("\ufeff")
    sections_raw: Dict[str, List[str]] = defaultdict(list)
    cur: Optional[str] = None
    for line in text.splitlines():
        s = line.strip()
        if not s or s in ("{", "}"):
            continue
        if s.startswith("[") and s.endswith("]"):
            cur = s[1:-1].strip()
        elif cur is not None:
            sections_raw[cur].append(s)

    resolution = 192
    for line in sections_raw.get("Song", []):
        m = re.match(r"Resolution\s*=\s*(\d+)", line, re.IGNORECASE)
        if m:
            resolution = max(1, int(m.group(1)))

    tempos: List[TempoPoint] = []
    time_sigs: List[TimeSigPoint] = []
    for line in sections_raw.get("SyncTrack", []):
        m = re.match(r"(\d+)\s*=\s*B\s+(\d+)", line)
        if m:
            tempos.append(TempoPoint(int(m.group(1)), int(m.group(2)) / 1000.0))
            continue
        m = re.match(r"(\d+)\s*=\s*TS\s+(\d+)(?:\s+(\d+))?", line)
        if m:
            num = int(m.group(2))
            den_exp = int(m.group(3)) if m.group(3) is not None else 2
            time_sigs.append(TimeSigPoint(int(m.group(1)), num, 1 << den_exp))

    if not tempos:
        tempos = [TempoPoint(0, 120.0)]
    if not time_sigs:
        time_sigs = [TimeSigPoint(0, 4, 4)]

    sections: List[SectionEvent] = []
    for line in sections_raw.get("Events", []):
        m = re.match(r'(\d+)\s*=\s*E\s+"([^"]+)"', line)
        if m:
            txt = m.group(2)
            if re.match(r"^(?:section\s+|prc_)", txt, re.IGNORECASE):
                sec = clean_section_name(txt)
                if sec:
                    sections.append(SectionEvent(int(m.group(1)), sec))

    drum_lines = sections_raw.get("ExpertDrums") or []
    if not drum_lines:
        raise ValueError(".chart has no [ExpertDrums] section")

    by_tick: Dict[int, List[int]] = defaultdict(list)
    has_2x = False
    cymbal_flags_seen = False
    for line in drum_lines:
        m = re.match(r"(\d+)\s*=\s*N\s+(\d+)\s+(\d+)", line)
        if not m:
            continue
        tick = int(m.group(1))
        code = int(m.group(2))
        by_tick[tick].append(code)
        if code in (66, 67, 68):
            cymbal_flags_seen = True
        if code == 32:
            has_2x = True

    hits: List[DrumHit] = []
    for tick in sorted(by_tick.keys()):
        codes = set(by_tick[tick])
        cym_y = 66 in codes
        cym_b = 67 in codes
        cym_g = 68 in codes
        # Moonscraper accent (34-38) and ghost (40-44) markers
        accent_map = {1: 34 in codes, 2: 35 in codes, 3: 36 in codes, 4: 37 in codes}
        ghost_map = {1: 40 in codes, 2: 41 in codes, 3: 42 in codes, 4: 43 in codes}

        if 0 in codes or (include_2x_kick and 32 in codes):
            hits.append(DrumHit(tick=tick, lane="kick", velocity=114))
        if 1 in codes:
            gh = ghost_map[1]
            ac = accent_map[1]
            hits.append(DrumHit(tick=tick, lane="snare", velocity=44 if gh else (122 if ac else 114), accent=ac, ghost=gh))
        if 2 in codes:
            lane = "hihat" if cym_y else "tom_a"
            gh = ghost_map[2]
            ac = accent_map[2]
            hits.append(DrumHit(tick=tick, lane=lane, velocity=48 if gh else (112 if ac else 92), accent=ac, ghost=gh))
        if 3 in codes:
            lane = "ride" if cym_b else "tom_m"
            ac = accent_map[3]
            hits.append(DrumHit(tick=tick, lane=lane, velocity=114 if ac else 98, accent=ac))
        if 4 in codes:
            lane = "crash" if cym_g else "surdo"
            ac = accent_map[4]
            hits.append(DrumHit(tick=tick, lane=lane, velocity=120 if ac else 108, accent=ac))

    tempos.sort(key=lambda t: t.tick)
    time_sigs.sort(key=lambda t: t.tick)
    sections.sort(key=lambda s: s.tick)
    hits.sort(key=lambda h: (h.tick, h.lane))

    return ParsedChart(
        source_format="chart",
        resolution=resolution,
        tempos=tempos,
        time_sigs=time_sigs,
        sections=sections,
        hits=hits,
        pro_markers_found=cymbal_flags_seen,
        has_2x_kick=has_2x,
    )


# ---------------------------------------------------------------------------
# 5. Measure Segmentation, Section Selection & Pattern Extraction
# ---------------------------------------------------------------------------

@dataclasses.dataclass
class Measure:
    index: int
    start_tick: int
    end_tick: int
    numerator: int
    denominator: int
    quarters: float
    bpm: float
    section: str
    hits: List[DrumHit]


def bpm_at_tick(tempos: Sequence[TempoPoint], tick: int) -> float:
    cur = tempos[0].bpm if tempos else 120.0
    for tp in tempos:
        if tp.tick <= tick:
            cur = tp.bpm
        else:
            break
    return cur


def section_at_tick(sections: Sequence[SectionEvent], tick: int) -> str:
    if not sections:
        return "Intro"
    cur = ""
    for sec in sections:
        if sec.tick <= tick + 12:
            cur = sec.name
        else:
            break
    return cur


def segment_into_measures(chart: ParsedChart) -> List[Measure]:
    if not chart.hits:
        return []
    max_tick = chart.hits[-1].tick + chart.resolution * 4
    ts_list = sorted(chart.time_sigs, key=lambda t: t.tick)
    if ts_list[0].tick > 0:
        ts_list.insert(0, TimeSigPoint(0, 4, 4))

    measures: List[Measure] = []
    cur_tick = 0
    ts_idx = 0
    bar_idx = 0
    while cur_tick < max_tick and bar_idx < 2000:
        while ts_idx + 1 < len(ts_list) and ts_list[ts_idx + 1].tick <= cur_tick:
            ts_idx += 1
        ts = ts_list[ts_idx]
        quarters = ts.numerator * 4.0 / ts.denominator
        bar_ticks = max(1, int(round(quarters * chart.resolution)))
        next_tick = cur_tick + bar_ticks
        if ts_idx + 1 < len(ts_list) and cur_tick < ts_list[ts_idx + 1].tick < next_tick:
            # Snap to upcoming time signature change if close
            delta = ts_list[ts_idx + 1].tick - cur_tick
            if delta >= bar_ticks * 0.5:
                next_tick = ts_list[ts_idx + 1].tick
        # Median BPM across measure
        mid_tick = (cur_tick + next_tick) // 2
        bpm = bpm_at_tick(chart.tempos, mid_tick)
        sec = section_at_tick(chart.sections, cur_tick)
        measures.append(
            Measure(
                index=bar_idx,
                start_tick=cur_tick,
                end_tick=next_tick,
                numerator=ts.numerator,
                denominator=ts.denominator,
                quarters=quarters,
                bpm=bpm,
                section=sec,
                hits=[],
            )
        )
        cur_tick = next_tick
        bar_idx += 1

    # Assign each hit to its measure (with tiny early-pickup tolerance of 1/32 beat)
    tol = max(2, chart.resolution // 32)
    m_idx = 0
    for hit in chart.hits:
        while m_idx + 1 < len(measures) and hit.tick >= measures[m_idx].end_tick - tol:
            m_idx += 1
        if m_idx < len(measures):
            measures[m_idx].hits.append(hit)

    return measures


def bar_signature(m: Measure, ppq: int) -> frozenset:
    """Coarse 16th-grid signature of a bar for pattern similarity clustering."""
    sig = set()
    for h in m.hits:
        q = max(0.0, (h.tick - m.start_tick) / ppq)
        slot = int(round(q * 4.0))
        sig.add((h.lane, slot))
    return frozenset(sig)


def jaccard(a: frozenset, b: frozenset) -> float:
    if not a and not b:
        return 1.0
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def match_section_bars(measures: Sequence[Measure], hints: Sequence[str]) -> List[int]:
    if not hints:
        return [m.index for m in measures if m.hits]
    matched: List[int] = []
    for hint in hints:
        pat = re.compile(re.escape(hint).replace(r"\_", r"[\s_-]*").replace("_", r"[\s_-]*"), re.IGNORECASE)
        found = [m.index for m in measures if m.hits and pat.search(m.section)]
        if found:
            matched.extend(found)
            break
    return sorted(set(matched))


def pick_representative_window(
    measures: Sequence[Measure],
    candidate_indices: Sequence[int],
    win_bars: int,
    ppq: int,
    expected_meter: Tuple[int, int],
) -> Tuple[List[Measure], str]:
    """
    Inside candidate_indices, finds the `win_bars`-bar window whose drum pattern
    repeats most consistently across the section (avoiding isolated fill/transition bars).
    """
    valid_set = set(candidate_indices)
    sigs = {m.index: bar_signature(m, ppq) for m in measures}

    windows: List[List[int]] = []
    for idx in sorted(candidate_indices):
        seq = list(range(idx, idx + win_bars))
        if all(i in valid_set and i < len(measures) and len(measures[i].hits) >= 2 for i in seq):
            windows.append(seq)

    if not windows:
        # Fallback: first non-empty contiguous window in the song
        non_empty = [m.index for m in measures if len(m.hits) >= 2]
        if not non_empty:
            non_empty = [m.index for m in measures if m.hits]
        start = non_empty[0] if non_empty else 0
        seq = [i for i in range(start, min(len(measures), start + win_bars))]
        return [measures[i] for i in seq], measures[start].section if measures else "Intro"

    def window_sig(seq: List[int]) -> List[frozenset]:
        return [sigs[i] for i in seq]

    win_sigs = [window_sig(w) for w in windows]
    best_score = -1e9
    best_win = windows[0]

    for i, w in enumerate(windows):
        ws = win_sigs[i]
        # Count how many other non-overlapping windows have high similarity
        rep_score = 0.0
        for j, other in enumerate(windows):
            if abs(other[0] - w[0]) < win_bars:
                continue
            sim = sum(jaccard(ws[k], win_sigs[j][k]) for k in range(win_bars)) / win_bars
            if sim >= 0.78:
                rep_score += sim * 2.0
            elif sim >= 0.60:
                rep_score += sim * 0.5

        # Prefer matching expected meter
        meter_bonus = sum(
            3.0 for idx in w if (measures[idx].numerator, measures[idx].denominator) == expected_meter
        )
        # Prefer bars that are NOT heavy transition fills (huge tom-only endings)
        avg_hits = sum(len(measures[idx].hits) for idx in w) / win_bars
        density_bonus = min(4.0, avg_hits / 6.0)
        # Prefer earlier occurrences on ties (e.g., Verse 1 / Chorus 1)
        early_bonus = -0.015 * w[0]
        # Prefer starting on an even bar boundary within the section
        align_bonus = 0.4 if (w[0] - windows[0][0]) % win_bars == 0 else 0.0

        total = rep_score + meter_bonus + density_bonus + early_bonus + align_bonus
        if total > best_score:
            best_score = total
            best_win = w

    return [measures[i] for i in best_win], measures[best_win[0]].section


def pick_intro_window(measures: Sequence[Measure], spec: PegadaSpec) -> Tuple[List[Measure], str]:
    """
    For Intro / Entrance pegadas, locate the exact bar where the drums truly enter
    (skipping empty silence bars and single-hit count-in stick taps followed by empty bars).
    """
    intro_bars = match_section_bars(measures, spec.section_hints)
    search_pool = intro_bars if intro_bars else [m.index for m in measures if m.hits]
    if not search_pool:
        return [], "Intro"

    # Find first substantive drum entry bar (skipping isolated hits followed by empty silence bars)
    start_bar = search_pool[0]
    for idx in search_pool:
        m = measures[idx]
        nxt = measures[idx + 1] if idx + 1 < len(measures) else None
        if nxt is not None and len(nxt.hits) == 0:
            continue
        has_drum_body = any(h.lane in ("kick", "snare", "tom_a", "tom_m", "surdo") for h in m.hits)
        if len(m.hits) >= 3 and (has_drum_body or (nxt and len(nxt.hits) >= 4)):
            start_bar = idx
            break
        if len(m.hits) >= 2 and has_drum_body and (nxt is None or len(nxt.hits) >= 2):
            start_bar = idx
            break

    # Special musical precision for iconic intros:
    # - Smells Like Teen Spirit: 2 bars starting right where snare/kick intro fill starts
    # - Enter Sandman: start where floor tom + kick pulse begins (first bar with >= 6 tom/kick hits)
    if spec.id == "pegada-enter-sandman":
        for idx in range(start_bar, min(len(measures), start_bar + 24)):
            toms = sum(1 for h in measures[idx].hits if h.lane in ("surdo", "tom_a", "tom_m"))
            if toms >= 5:
                start_bar = idx
                break
    elif spec.id == "pegada-painkiller":
        for idx in range(start_bar, min(len(measures), start_bar + 12)):
            kicks = sum(1 for h in measures[idx].hits if h.lane == "kick")
            if kicks >= 8:
                start_bar = idx
                break

    end_bar = min(len(measures), start_bar + spec.bars)
    chosen = list(measures[start_bar:end_bar])
    return chosen, chosen[0].section if chosen else "Intro"


def extract_pegada_measures(chart: ParsedChart, spec: PegadaSpec) -> Tuple[List[Measure], str]:
    measures = segment_into_measures(chart)
    if not measures:
        raise ValueError("Chart has no drum measures")

    if spec.section_kind == "intro":
        return pick_intro_window(measures, spec)

    if spec.section_kind == "verse_chorus":
        half = max(1, spec.bars // 2)
        verse_pool = match_section_bars(measures, ("verse", "verse 1", "intro"))
        chorus_pool = match_section_bars(measures, ("chorus", "chorus 1", "loud", "heavy"))
        if verse_pool and chorus_pool:
            v_bars, v_sec = pick_representative_window(measures, verse_pool, half, chart.resolution, spec.expected_meter)
            c_bars, c_sec = pick_representative_window(measures, chorus_pool, spec.bars - half, chart.resolution, spec.expected_meter)
            return v_bars + c_bars, f"{v_sec} + {c_sec}"
        # Fallback to single groove if sections missing
        pool = [m.index for m in measures if m.hits]
        return pick_representative_window(measures, pool, spec.bars, chart.resolution, spec.expected_meter)

    # groove / verse / chorus
    pool = match_section_bars(measures, spec.section_hints)
    if len(pool) < spec.bars:
        pool = [m.index for m in measures if m.hits]
    return pick_representative_window(measures, pool, spec.bars, chart.resolution, spec.expected_meter)


# ---------------------------------------------------------------------------
# 6. Quantization (Binary vs. Ternary Auto-Detection) & Biomechanical Sticking
# ---------------------------------------------------------------------------

def detect_subdivision_and_quantize(
    selected_measures: Sequence[Measure],
    ppq: int,
    spec: PegadaSpec,
) -> Tuple[str, int, List[List[Dict[str, Any]]]]:
    """
    Evaluates binary (1/8, 1/16, 1/32 -> steps 4 or 8 per quarter) vs.
    ternary (triplet / shuffle -> steps 3 or 6 per quarter) quantization RMS error,
    quantizes every hit cleanly within `[0, quarters)`, deduplicates simultaneous
    same-lane hits, and assigns biomechanical R/L sticking.
    """
    raw_offsets: List[float] = []
    for m in selected_measures:
        for h in m.hits:
            q = (h.tick - m.start_tick) / ppq
            q = max(0.0, min(m.quarters - 1e-4, q))
            raw_offsets.append(q)

    def grid_error(divs_per_quarter: int) -> float:
        if not raw_offsets:
            return 0.0
        sq = 0.0
        for q in raw_offsets:
            snapped = round(q * divs_per_quarter) / divs_per_quarter
            sq += (q - snapped) ** 2
        return math.sqrt(sq / len(raw_offsets))

    err_bin16 = grid_error(4)
    err_bin32 = grid_error(8)
    err_tri12 = grid_error(3)
    err_tri24 = grid_error(6)

    # Check if notes genuinely sit on triplet offsets (1/3, 2/3, 1/6, 5/6) rather than 32nd binary offsets (1/8, 3/8, 5/8, 7/8)
    triplet_hits = sum(
        1
        for q in raw_offsets
        if min(abs((q * 6) - round(q * 6)), 1.0) < 0.14
        and abs((q * 8) - round(q * 8)) > 0.22
    )
    thirtysecond_hits = sum(
        1
        for q in raw_offsets
        if abs((q * 8) - round(q * 8)) < 0.14
        and abs((q * 4) - round(q * 4)) > 0.22
    )

    if triplet_hits >= max(2, int(len(raw_offsets) * 0.10)) and err_tri24 < err_bin32 * 0.72 and err_tri24 < err_bin16 * 0.72:
        subdivision = "ternary"
        divs = 6 if err_tri24 < err_tri12 * 0.65 else 3
    elif thirtysecond_hits >= max(2, int(len(raw_offsets) * 0.08)) and err_bin32 < err_bin16 * 0.65:
        subdivision = "binary"
        divs = 8
    else:
        subdivision = "binary"
        divs = 4

    # Quantize per bar & deduplicate same-slot same-lane hits
    bars_cells: List[List[Dict[str, Any]]] = []
    for bar_idx, m in enumerate(selected_measures):
        dedup: Dict[Tuple[float, str], Dict[str, Any]] = {}
        for h in m.hits:
            q_raw = max(0.0, (h.tick - m.start_tick) / ppq)
            q_snap = round(q_raw * divs) / divs
            if q_snap >= m.quarters - 1e-6:
                q_snap = max(0.0, m.quarters - (1.0 / divs))
            q_val = round(q_snap, 3)

            flags: Dict[str, bool] = {}
            if h.lane == "hihat":
                if h.pedal_hat:
                    flags["pedal"] = True
                elif h.open_hat or (spec.prefer_open_hat and bar_idx >= 0):
                    flags["open"] = True
            if h.lane in ("ride", "crash"):
                flags["cymbal"] = True
            if h.accent:
                flags["accent"] = True
            if h.ghost:
                flags["ghost"] = True

            key = (q_val, h.lane)
            existing = dedup.get(key)
            if existing is None or h.velocity > existing["velocity"]:
                cell_obj: Dict[str, Any] = {
                    "quarter": q_val,
                    "lane": h.lane,
                    "velocity": int(max(32, min(127, h.velocity))),
                }
                if flags:
                    cell_obj["flags"] = flags
                dedup[key] = cell_obj

        cells = sorted(dedup.values(), key=lambda c: (c["quarter"], c["lane"]))
        assign_biomechanical_hands(cells)
        bars_cells.append(cells)

    return subdivision, divs, bars_cells


def assign_biomechanical_hands(cells: List[Dict[str, Any]]) -> None:
    """
    Assigns realistic right-handed R/L sticking to non-foot cells inside a bar:
    - Never assigns `hand` to `kick` or `hihat` with `pedal: true`.
    - Simultaneous cymbal + snare -> R on cymbal, L on snare.
    - Simultaneous 2-hand tom/snare -> R on lower/right-side drum, L on left-side drum.
    - Fast consecutive non-cymbal runs (<= 0.30 quarter apart) alternate R/L smoothly.
    - Ostinato cymbal (hihat/ride/crash) uses R unless 16th-note alternating hats.
    """
    by_q: Dict[float, List[Dict[str, Any]]] = defaultdict(list)
    for c in cells:
        if c["lane"] == "kick":
            continue
        if c["lane"] == "hihat" and (c.get("flags") or {}).get("pedal"):
            continue
        by_q[c["quarter"]].append(c)

    sorted_qs = sorted(by_q.keys())
    # Detect 16th-note two-handed hi-hat ostinato (like Everlong)
    hat_qs = [q for q in sorted_qs if any(c["lane"] == "hihat" for c in by_q[q])]
    fast_hat_pairs = sum(1 for a, b in zip(hat_qs, hat_qs[1:]) if 0.15 <= (b - a) <= 0.30)
    two_hand_hats = fast_hat_pairs >= 6

    last_hand = "L"
    last_q = -10.0
    hat_idx = 0

    right_priority = {"crash": 5, "ride": 4, "surdo": 3, "tom_m": 2, "tom_a": 1, "hihat": 4, "snare": 0}

    for q in sorted_qs:
        group = by_q[q]
        if len(group) >= 2:
            # Sort so highest right-hand priority gets R, others get L
            ordered = sorted(group, key=lambda c: right_priority.get(c["lane"], 1), reverse=True)
            ordered[0]["hand"] = "R"
            for other in ordered[1:]:
                other["hand"] = "L"
            last_hand = "R"
            last_q = q
            if any(c["lane"] == "hihat" for c in group):
                hat_idx += 1
            continue

        c = group[0]
        lane = c["lane"]
        dt = q - last_q
        if lane == "hihat":
            if two_hand_hats:
                c["hand"] = "R" if hat_idx % 2 == 0 else "L"
            else:
                c["hand"] = "R"
            hat_idx += 1
            last_hand = c["hand"]
        elif lane in ("ride", "crash"):
            c["hand"] = "R"
            last_hand = "R"
        elif lane == "snare":
            if dt <= 0.30:
                c["hand"] = "L" if last_hand == "R" else "R"
            else:
                c["hand"] = "L"
            last_hand = c["hand"]
        else:
            # Toms: alternate R/L on runs, default R on downbeats
            if dt <= 0.55:
                c["hand"] = "L" if last_hand == "R" else "R"
            else:
                c["hand"] = "R"
            last_hand = c["hand"]
        last_q = q


# ---------------------------------------------------------------------------
# 7. ASCII Grid Visualizer for Audit Report
# ---------------------------------------------------------------------------

ASCII_ROWS = (
    ("CR", "crash"),
    ("RD", "ride"),
    ("HH", "hihat"),
    ("SN", "snare"),
    ("T1", "tom_a"),
    ("T2", "tom_m"),
    ("FT", "surdo"),
    ("KK", "kick"),
)


def render_ascii_grid(
    bars_cells: Sequence[Sequence[Dict[str, Any]]],
    meter: Tuple[int, int],
    divs: int,
) -> str:
    quarters = meter[0] * 4.0 / meter[1]
    steps_per_bar = max(1, int(round(quarters * divs)))
    # Show up to 2 bars when dense (divs >= 6) or up to 4 bars otherwise so lines stay clean
    max_shown = 2 if divs >= 6 else 4
    shown_bars = list(bars_cells[:max_shown])

    # Determine which voices actually appear so grid stays clean & scannable
    present_lanes = {c["lane"] for bar in shown_bars for c in bar}
    rows = [r for r in ASCII_ROWS if r[1] in present_lanes]

    # Build beat ruler
    ruler_parts: List[str] = []
    for _ in shown_bars:
        seg = []
        for s in range(steps_per_bar):
            rem = s % divs
            if rem == 0:
                seg.append(str((s // divs) + 1))
            elif divs in (4, 6, 8) and rem == divs // 2:
                seg.append("&")
            elif divs == 3 and rem == 1:
                seg.append("t")
            else:
                seg.append(".")
        ruler_parts.append("".join(seg))
    lines = [f"    |{'|'.join(ruler_parts)}|"]

    for label, lane in rows:
        bar_strs: List[str] = []
        for bar in shown_bars:
            grid = ["-"] * steps_per_bar
            for c in bar:
                if c["lane"] != lane:
                    continue
                idx = int(round(c["quarter"] * divs))
                if 0 <= idx < steps_per_bar:
                    flags = c.get("flags") or {}
                    if lane == "hihat" and flags.get("open"):
                        sym = "O"
                    elif lane == "hihat" and flags.get("pedal"):
                        sym = "p"
                    elif flags.get("ghost"):
                        sym = "g"
                    elif lane in ("crash", "ride", "hihat"):
                        sym = "x"
                    else:
                        sym = "o"
                    grid[idx] = sym
            bar_strs.append("".join(grid))
        lines.append(f"{label:<3} |{'|'.join(bar_strs)}|")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# 8. Main Pipeline
# ---------------------------------------------------------------------------

def normalize_bpm(raw_bpm: float, spec: PegadaSpec) -> int:
    bpm = raw_bpm
    lo, hi = spec.bpm_tolerance
    # If chart was authored at double-time or half-time relative to expected BPM, bring it into musical range
    if bpm > hi and lo <= bpm / 2.0 <= hi:
        bpm = bpm / 2.0
    elif bpm < lo and lo <= bpm * 2.0 <= hi:
        bpm = bpm * 2.0
    return max(40, min(240, int(round(bpm))))


def process_all(cache_dir: Path, keep_cache: bool) -> int:
    # Step 1: Group by unique song so each song is searched and downloaded ONCE
    unique_songs: Dict[str, PegadaSpec] = {}
    for spec in PEGADA_SPECS:
        unique_songs.setdefault(spec.song_key, spec)

    print(f"Inventory: {len(PEGADA_SPECS)} pegadas across {len(unique_songs)} unique songs.")

    downloaded_songs: Dict[str, Dict[str, Any]] = {}
    song_failures: Dict[str, str] = {}

    for idx, (song_key, spec) in enumerate(unique_songs.items(), start=1):
        print(f"[{idx:02d}/{len(unique_songs)}] Searching Enchor: {spec.artist} - {spec.song} ...", flush=True)
        try:
            best, alts, miss_note = find_best_chart(spec)
            if not best:
                song_failures[song_key] = miss_note or "Nenhum chart Pro Drums encontrado no Chorus Encore"
                print(f"    -> NOT FOUND ({song_failures[song_key]})")
                continue

            # Try best candidate, fallback to runner-ups if download or parsing fails
            candidates = [best] + [a for a in alts if a.get("md5") != best.get("md5")]
            parsed_ok = None
            chosen_item = None
            last_err = ""
            for cand in candidates[:3]:
                try:
                    files = download_chart_only(cand, cache_dir)
                    # Prefer notes.mid when present, else notes.chart
                    if "notes.mid" in files:
                        parsed = parse_pro_drums_midi(files["notes.mid"], include_2x_kick=spec.prefer_double_kick)
                    elif "notes.chart" in files:
                        parsed = parse_pro_drums_chart(files["notes.chart"], include_2x_kick=spec.prefer_double_kick)
                    else:
                        raise ValueError("No notes.mid or notes.chart")
                    if not parsed.hits:
                        raise ValueError("Zero drum hits parsed")
                    parsed_ok = parsed
                    chosen_item = cand
                    break
                except Exception as exc:
                    last_err = str(exc)
                    continue

            if parsed_ok is None or chosen_item is None:
                song_failures[song_key] = f"Falha ao baixar/parsear Pro Drums: {last_err}"
                print(f"    -> FAILED: {last_err}")
                continue

            downloaded_songs[song_key] = {
                "item": chosen_item,
                "parsed": parsed_ok,
            }
            print(
                f"    -> OK: {chosen_item.get('name')} by {chosen_item.get('charter')} "
                f"({parsed_ok.source_format}, hits={len(parsed_ok.hits)}, pro={parsed_ok.pro_markers_found}, sections={len(parsed_ok.sections)})"
            )
            time.sleep(0.2)
        except Exception as exc:
            song_failures[song_key] = str(exc)
            print(f"    -> ERROR: {exc}")

    # Step 2: Extract each of the 23 pegadas
    imported_map: Dict[str, Dict[str, Any]] = {}
    report_entries: List[Dict[str, Any]] = []

    for spec in PEGADA_SPECS:
        bundle = downloaded_songs.get(spec.song_key)
        if not bundle:
            reason = song_failures.get(spec.song_key, "Não encontrada")
            report_entries.append(
                {
                    "spec": spec,
                    "status": "Não encontrada",
                    "reason": reason,
                }
            )
            continue

        item = bundle["item"]
        parsed: ParsedChart = bundle["parsed"]
        # Re-parse with spec-specific 2x kick flag if needed (e.g., Painkiller / Eagle Fly Free)
        if spec.prefer_double_kick and parsed.has_2x_kick:
            md5 = str(item["md5"]).strip().lower()
            cdir = cache_dir / md5
            if (cdir / "notes.mid").exists():
                parsed = parse_pro_drums_midi(cdir / "notes.mid", include_2x_kick=True)
            elif (cdir / "notes.chart").exists():
                parsed = parse_pro_drums_chart(cdir / "notes.chart", include_2x_kick=True)

        try:
            selected_measures, sec_label = extract_pegada_measures(parsed, spec)
            if not selected_measures:
                raise ValueError("No measures extracted")

            # Normalize meter & BPM
            first_m = selected_measures[0]
            meter = [first_m.numerator, first_m.denominator]
            # Verify all extracted measures match the opening meter; otherwise trim to consistent meter
            consistent = [m for m in selected_measures if [m.numerator, m.denominator] == meter]
            if not consistent:
                consistent = list(selected_measures)
            selected_measures = consistent

            avg_bpm = sum(m.bpm for m in selected_measures) / len(selected_measures)
            bpm_target = normalize_bpm(avg_bpm, spec)
            bpm_min = max(50, min(bpm_target, int(round(bpm_target * 0.94))))

            subdivision, divs, bars_cells = detect_subdivision_and_quantize(selected_measures, parsed.resolution, spec)
            # Ensure non-empty bars
            non_empty_indices = [i for i, b in enumerate(bars_cells) if b]
            if not non_empty_indices:
                raise ValueError("Extracted bars had zero notes after quantization")

            layers = [{"cells": bar_cells, "onlyBars": [i]} for i, bar_cells in enumerate(bars_cells)]
            total_notes = sum(len(b) for b in bars_cells)

            # Determine status: OK vs Revisar manualmente
            warnings: List[str] = []
            if tuple(meter) != spec.expected_meter:
                warnings.append(f"compasso extraído {meter[0]}/{meter[1]} difere do esperado {spec.expected_meter[0]}/{spec.expected_meter[1]}")
            if not parsed.pro_markers_found and not has_pro_drums(item):
                warnings.append("marcadores Pro Drums não encontrados no arquivo; verificar pratos/tons")
            if total_notes < 6:
                warnings.append(f"poucas notas extraídas ({total_notes})")
            if not (spec.bpm_tolerance[0] <= bpm_target <= spec.bpm_tolerance[1]):
                warnings.append(f"BPM {bpm_target} fora da faixa esperada {spec.bpm_tolerance}")

            status = "Revisar manualmente" if warnings else "OK"
            bar_nums = [m.index + 1 for m in selected_measures]
            if len(bar_nums) == 1:
                bars_label = f"Comp. {bar_nums[0]}"
            elif bar_nums == list(range(bar_nums[0], bar_nums[0] + len(bar_nums))):
                bars_label = f"Comp. {bar_nums[0]}–{bar_nums[-1]}"
            else:
                bars_label = "Comp. " + ", ".join(str(n) for n in bar_nums)

            imported_map[spec.id] = {
                "id": spec.id,
                "module": spec.module,
                "song": str(item.get("name") or spec.song),
                "artist": str(item.get("artist") or spec.artist),
                "charter": str(item.get("charter") or "Desconhecido"),
                "sourceMd5": str(item.get("md5") or "").lower(),
                "sourceFormat": parsed.source_format,
                "sourceSection": sec_label,
                "sourceBars": bar_nums,
                "bpmMin": bpm_min,
                "bpmTarget": bpm_target,
                "bars": len(bars_cells),
                "meter": meter,
                "subdivision": subdivision,
                "layers": layers,
            }

            ascii_grid = render_ascii_grid(bars_cells, (meter[0], meter[1]), divs)
            report_entries.append(
                {
                    "spec": spec,
                    "status": status,
                    "warnings": warnings,
                    "song": imported_map[spec.id]["song"],
                    "artist": imported_map[spec.id]["artist"],
                    "charter": imported_map[spec.id]["charter"],
                    "md5": imported_map[spec.id]["sourceMd5"],
                    "sourceFormat": parsed.source_format,
                    "section": sec_label,
                    "barsLabel": bars_label,
                    "bpm": bpm_target,
                    "meter": f"{meter[0]}/{meter[1]}",
                    "subdivision": subdivision,
                    "noteCount": total_notes,
                    "ascii": ascii_grid,
                }
            )
        except Exception as exc:
            report_entries.append(
                {
                    "spec": spec,
                    "status": "Revisar manualmente",
                    "reason": str(exc),
                }
            )

    # Write JSON catalog
    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(imported_map, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Write Markdown Audit Report
    write_report(report_entries, OUTPUT_REPORT)

    ok_cnt = sum(1 for r in report_entries if r["status"] == "OK")
    rev_cnt = sum(1 for r in report_entries if r["status"] == "Revisar manualmente")
    miss_cnt = sum(1 for r in report_entries if r["status"] == "Não encontrada")
    print(f"\nDone! OK={ok_cnt}, Revisar manualmente={rev_cnt}, Não encontrada={miss_cnt}")
    print(f"Catalog JSON: {OUTPUT_JSON}")
    print(f"Audit Report: {OUTPUT_REPORT}")

    if not keep_cache and cache_dir.exists():
        shutil.rmtree(cache_dir, ignore_errors=True)
        print(f"Cleaned temporary cache: {cache_dir}")

    return 0


def write_report(entries: Sequence[Dict[str, Any]], out_path: Path) -> None:
    ok_cnt = sum(1 for r in entries if r["status"] == "OK")
    rev_cnt = sum(1 for r in entries if r["status"] == "Revisar manualmente")
    miss_cnt = sum(1 for r in entries if r["status"] == "Não encontrada")

    lines: List[str] = [
        "# Relatório de Importação — Pegadas de Música (Chorus Encore Pro Drums)",
        "",
        f"- **Total de pegadas:** {len(entries)}",
        f"- **OK:** {ok_cnt}",
        f"- **Revisar manualmente:** {rev_cnt}",
        f"- **Não encontrada:** {miss_cnt}",
        "",
        "## Resumo Geral",
        "",
        "| # | ID | Status | Música / Artista | Charter | Fonte | Seção e Compassos | BPM | Compasso | Grade |",
        "| :-: | :--- | :--- | :--- | :--- | :-: | :--- | :-: | :-: | :-: |",
    ]

    for idx, entry in enumerate(entries, start=1):
        spec: PegadaSpec = entry["spec"]
        st = entry["status"]
        if "ascii" in entry:
            lines.append(
                f"| {idx} | `{spec.id}` | **{st}** | {entry['song']} — {entry['artist']} | {entry['charter']} | `.{entry['sourceFormat']}` | {entry['section']} — {entry['barsLabel']} | {entry['bpm']} | {entry['meter']} | {entry['subdivision']} |"
            )
        else:
            lines.append(
                f"| {idx} | `{spec.id}` | **{st}** | {spec.song} — {spec.artist} | — | — | {entry.get('reason', '—')} | — | — | — |"
            )

    lines.append("")
    lines.append("## Detalhamento e Grade ASCII das 23 Pegadas")
    lines.append("")

    for idx, entry in enumerate(entries, start=1):
        spec: PegadaSpec = entry["spec"]
        lines.append(f"### {idx}. `{spec.id}` — {spec.title}")
        lines.append(f"- **Status:** {entry['status']}")
        if "ascii" not in entry:
            lines.append(f"- **Motivo:** {entry.get('reason', 'Não encontrada')}")
            lines.append("")
            continue
        lines.append(
            f"- **Fonte:** {entry['song']} ({entry['artist']}) · Charter: `{entry['charter']}` · `.{entry['sourceFormat']}` (`https://www.enchor.us/chart/{entry['md5']}`)"
        )
        lines.append(
            f"- **Trecho extraído:** `{entry['section']}` — {entry['barsLabel']} · **{entry['bpm']} BPM** · **{entry['meter']}** · subdivisão `{entry['subdivision']}` ({entry['noteCount']} notas)"
        )
        if entry.get("warnings"):
            lines.append(f"- **Observações:** {'; '.join(entry['warnings'])}")
        lines.append("")
        lines.append("```text")
        lines.append(entry["ascii"])
        lines.append("```")
        lines.append("")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Import real Pro Drums grooves from Chorus Encore.")
    parser.add_argument("--cache-dir", type=Path, default=DEFAULT_CACHE_DIR, help="Temporary cache directory")
    parser.add_argument("--keep-cache", action="store_true", help="Keep /tmp/enchor_cache after extraction")
    args = parser.parse_args()
    return process_all(args.cache_dir, args.keep_cache)


if __name__ == "__main__":
    sys.exit(main())
