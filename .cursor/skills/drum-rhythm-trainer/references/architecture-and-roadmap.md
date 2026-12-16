# DrumTrainner — Architecture & Roadmap

## Vision

DrumTrainner is a browser-first drum rhythm trainer aimed at electronic kits (primary target: **Alesis Nitro Pro** via Web MIDI), with keyboard fallback and three visual languages (Rock Band–style 3D highway, Melodics-style lanes, and scrolling staff / partitura).

## Three-phase roadmap

### Phase 1 — MVP (removed)

The single-file trainer (`mvp-phase1/index.html` and the root meta-refresh) is gone. The live trainer is the Vite app.

**Goal:** Prove timing, input, judging, and hybrid UI with hand-authored JSON presets.

- Single polished HTML file (CSS + JS modular *within* the file)
- No heavy frameworks or npm deps
- Presets: Groove Verso, Rock + Virada, Hard Rock Ride, Música Completa (8 bars)
- Truly infinite loop via dynamic bar generation ahead of `AudioContext.currentTime`
- Web MIDI device selector + live note monitor + keyboard fallback
- Visual modes: Rock Band 3D | Melodics | Partitura (live switch, music keeps playing)

### Phase 2 — AI engine + Web App

**Live app:** `frontend/` on Cloudflare Pages. HTDemucs runs in the browser (`frontend/src/separate/`). Charts come from imports (`.chart`, MIDI, `.sng`, Enchor) or the editor. The browser does **not** estimate BPM from audio and does **not** build notes from a drum stem.

**Still only in `backend/`:** YouTube/upload ingest, `estimate_bpm` (`app/pipeline/analyze.py`), and drum-stem transcription (`app/pipeline/adt_transcribe.py`, fallback `app/pipeline/transcribe.py`), wired by `app/jobs.py`. Keep that tree until those two steps exist in the browser.

**Goal:** Turn any YouTube (or audio) source into a playable JSON score + practice stems.

| Concern | Technology |
|---------|------------|
| Frontend | Vite, React, TypeScript (`frontend/`) — modular port of Phase 1 engine |
| Backend | Python FastAPI (`backend/app/`) |
| Download | yt-dlp (URL) or multipart upload |
| Separation | Demucs `htdemucs` → `drums` / `bass` / `other` / `vocals` + `drumless.mp3` (local install, or the image under `backend/services/demucs/`). The root `docker-compose.yml` was removed. |
| Analysis | BPM + **multi-band / multi-label** onset transcription from the **drums stem only** → **same JSON score contract** (provisional; see transcription limits below) |
| Offline demo | `POST /api/jobs` with `source=fixture` + `backend/fixtures/sample_score.json` (no GPU / Demucs) |

Backend writes artifacts under `backend/storage/` (gitignored). The game engine must consume only the JSON contract + optional audio URLs — never Demucs internals.

When Demucs/torch **and** `SEPARATION_SERVICE_URL` are missing, URL/upload jobs **fail honestly** (PT-BR install hints). They must not auto-load the fixture or invent a fake song score. Fixture is only `source=fixture`. The Vite app no longer calls this API.

### Phase 3 — Game and training modes

**Goal:** Turn the highway into a practice session: hit judging, a real kit mapping, and loops the drummer can slow down.

Shipped on top of the same JSON score contract:

1. **Web MIDI** with the Alesis Nitro Pro XL preset, GM extras, pad-learn stored in `localStorage`, and the keyboard fallback
2. **Judging** — Perfeito ≤ ±45 ms, Bom ≤ ±100 ms, Erro — plus combo, accuracy, and a rush/drag average (Correndo / Atrasando)
3. **A–B loop**, **50%–100% speed without pitch change**, **4-beat count-in**, and **piece filtering** for beginners

Bar-similarity clustering (16th-note matrices into Groove Verso / Refrão / Viradas) is still a later step. It will keep feeding `sections[]`.

### Phase 4 — Chart editor and export (`frontend/src/editor/`)

**Goal:** Edit the loaded chart, or build a short practice groove, and save it in a format the importer already reads.

- Bar grid for the eight lanes, snap at 1/4, 1/8, 1/16, and 1/8T, with bar copy/paste and undo
- Preview uses its own `AudioContext` clock and lookahead; the playhead is drawn on `requestAnimationFrame`
- Export: song JSON, Clone Hero `.chart`, and a single-track MIDI file with channel-10 drums

## High-precision sync model

```
AudioContext.currentTime  ──►  Transport (startOffset, bpm, latencyMs)
         │
         ├── Lookahead scheduler (~100–140ms)
         │      • metronome clicks
         │      • guide groove SFX
         │      • optional hit confirmation SFX
         │
         └── rAF render loop
                • scroll notes by musical time
                • receptors / judgments / HUD
```

**Rules**

- Musical position (beats, bars) is derived only from `AudioContext.currentTime`, BPM, and transport start.
- Scheduler scans a short future window and `audioContext.create…().start(when)` for sample-accurate events.
- `requestAnimationFrame` paints; it must not advance the logical clock.
- Forbidden as game clock: `setInterval`, `setTimeout` chains, `Date.now()`, `performance.now()` for note timing (latency calibration may use measured offsets, but playback remains AC-clocked).

## JSON score contract

Canonical shape (versioned):

```ts
type Score = {
  version: number;
  title: string;
  bpm: number;
  timeSignature: [number, number]; // e.g. [4, 4]
  audio: {
    drums: string | null;   // Phase 2+ drums stem URL
    backing: string | null; // drumless mix (bass+other+vocals)
    bass?: string | null;
    other?: string | null;
    vocals?: string | null;
  };
  sections: Section[];
  notes: Note[];
};

type Section = {
  id: string;
  name: string;       // UI may localize display
  startBar: number;   // inclusive, 0-based
  barCount: number;
  kind: "groove" | "chorus" | "fill" | "other";
};

type Note = {
  bar: number;        // 0-based absolute bar index in the score pattern
  t: number;          // beat within bar (0 = downbeat)
  piece: PieceId;     // see MIDI mapping reference
  vel?: number;       // 1–127
};
```

**Infinite loop (Phase 1):** treat the score’s bar span as a pattern length. At runtime, instantiate notes into absolute bar indices `patternBar + n * patternLength` so the queue always holds **≥ 6 future bars** relative to the playhead; drop notes whose hit time is past the miss window.

### Automatic transcription limits (Phase 2)

Drum piece IDs come from **multi-band onset detection** (low/mid/high) plus **soft template scores** (band ratios, peak Hz, low-band tonality, rolloff, ZCR) on ~110 ms windows of the Demucs **drums** stem. **Multi-label** emission covers common overlaps (kick/tom + hat). Canonical IDs: `kick`, `snare`, `tom_*`, `hihat_*`, `ride`, `crash`.

This is **not** a trained drum transcription model (no ADTOF / torch kit net in-tree yet):

- Two-way overlaps can emit two notes; denser stacks are still under-detected
- Pedal hat vs stick hat, ghosts, and cymbal choice remain unreliable
- Events quantize to 16th notes
- Scores may include `meta.transcription: "provisional"`; the UI warns in PT-BR and points to the **stem mixer** as the reliable reference
- Regression fixture: SNA-like floor tom + hat pedal (`backend/tests/test_sna_intro_transcription.py`)

## Modular boundaries (SOLID / DRY)

Even in the MVP single file, keep clear sections:

| Module | Responsibility |
|--------|----------------|
| `AudioClock` | Transport, BPM, latency, scheduler |
| `InputHub` | Web MIDI + keyboard → canonical `piece` events |
| `HitJudge` | Window matching, combo/multiplier, miss detection |
| `ScoreLoop` | Pattern → absolute notes, section cursor |
| `RenderRockBand3D` / `RenderMelodics` / `RenderStaff` | Visual only |
| `Synth` | Metronome + drum one-shots (Web Audio) |

Phase 2 should promote these to real packages/modules without changing the score contract.

## Repository layout

```
.
├── frontend/                      # Live Vite React+TS app (Cloudflare Pages root)
│   ├── functions/                 # Pages Functions: /api/geo, /enchor-api, /enchor-files
│   └── src/{audio,score,judge,input,render,engine,separate,enchor,editor}/
├── backend/                       # FastAPI BPM + drum-stem transcription (not deployed)
│   ├── app/
│   ├── fixtures/
│   ├── storage/                   # runtime artifacts (gitignored)
│   ├── requirements.txt
│   └── requirements-demucs.txt
├── docs/DEPLOY.md
├── .cursor/skills/drum-rhythm-trainer/
└── README.md
```

## UI language

- Identifiers & comments: **English**
- Visible strings: **Brazilian Portuguese (PT-BR)** — e.g. Play/Pausar, Parar e Zerar, PERFEITO, CEDO, TARDE, ERRO, Ouvir Guia, Próxima Seção
