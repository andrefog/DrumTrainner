# DrumTrainner — Architecture & Roadmap

## Vision

DrumTrainner is a browser-first drum rhythm trainer aimed at electronic kits (primary target: **Alesis Nitro Pro** via Web MIDI), with keyboard fallback and three visual languages (Rock Band–style 3D highway, Melodics-style lanes, and scrolling staff / partitura).

## Three-phase roadmap

### Phase 1 — MVP (`mvp-phase1/index.html`)

**Goal:** Prove timing, input, judging, and hybrid UI with hand-authored JSON presets.

- Single polished HTML file (CSS + JS modular *within* the file)
- No heavy frameworks or npm deps
- Presets: Groove Verso, Rock + Virada, Hard Rock Ride, Música Completa (8 bars)
- Truly infinite loop via dynamic bar generation ahead of `AudioContext.currentTime`
- Web MIDI device selector + live note monitor + keyboard fallback
- Visual modes: Rock Band 3D | Melodics | Partitura (live switch, music keeps playing)

### Phase 2 — AI engine + Web App (`frontend/` + `backend/`)

**Goal:** Turn any YouTube (or audio) source into a playable JSON score + practice stems.

| Concern | Technology |
|---------|------------|
| Frontend | Vite, React, TypeScript (`frontend/`) — modular port of Phase 1 engine |
| Backend | Python FastAPI (`backend/app/`) |
| Download | yt-dlp (URL) or multipart upload |
| Separation | Demucs `htdemucs` → `drums` / `bass` / `other` / `vocals` + `drumless.mp3` (local install **or** Docker service on `:8091`) |
| Analysis | BPM + **band-feature** onset transcription from the **drums stem only** → **same JSON score contract** (approximate; see transcription limits below) |
| Offline demo | `POST /api/jobs` with `source=fixture` + `backend/fixtures/sample_score.json` (no GPU / Demucs) |

Backend writes artifacts under `backend/storage/` (gitignored). The game engine must consume only the JSON contract + optional audio URLs — never Demucs internals.

When Demucs/torch **and** `SEPARATION_SERVICE_URL` are missing, URL/upload jobs **fail honestly** (PT-BR install hints). They must not auto-load the fixture or invent a fake song score. Fixture remains an explicit button / `source=fixture`.

### Phase 3 — Smart training

**Goal:** Structure practice like a coach, not only a note highway.

1. Build **16th-note activation matrices** per bar of a piece
2. Cluster bars with **cosine** and/or **Jaccard** similarity
3. Auto-label sections: Groove Verso, Refrão, Viradas (fills), etc.
4. **Infinite section loops** with audible count-in
5. Practice **50%–100% speed without pitch change** (time-stretch on guide/backing)

Phase 3 still feeds the Phase 1/2 engine via the JSON contract (`sections[]` + `notes[]`).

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

Drum piece IDs are inferred from **spectral band energies** on ~80 ms windows around librosa onsets on the Demucs **drums** stem only. They map to the existing canonical IDs (`kick`, `snare`, `tom_*`, `hihat_*`, `ride`, `crash`).

This is **not** a trained drum transcription model:

- Simultaneous pieces usually become a single note
- Pedal hat vs stick hat, ghosts, and cymbal choice are unreliable
- Events quantize to 16th notes
- Treat the result as a practice sketch; hand-edit when the groove is wrong (e.g. kick+floor+hat pedal misread as snare/ride)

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
├── mvp-phase1/index.html          # Phase 1 (GitHub Pages)
├── index.html                     # Pages landing → mvp-phase1/
├── frontend/                      # Phase 2 Vite React+TS trainer
│   └── src/{audio,score,judge,input,render,engine,api,components}/
├── backend/
│   ├── app/                       # FastAPI + jobs + pipeline
│   ├── fixtures/                  # sample_score.json + silent stems
│   ├── storage/                   # runtime artifacts (gitignored)
│   ├── requirements.txt
│   └── requirements-demucs.txt    # optional heavy Demucs/torch
├── .cursor/skills/drum-rhythm-trainer/
└── README.md
```

## UI language

- Identifiers & comments: **English**
- Visible strings: **Brazilian Portuguese (PT-BR)** — e.g. Play/Pausar, Parar e Zerar, PERFEITO, CEDO, TARDE, ERRO, Ouvir Guia, Próxima Seção
