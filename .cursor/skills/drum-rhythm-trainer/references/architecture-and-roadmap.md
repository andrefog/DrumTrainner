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

### Phase 2 — In-browser stems + Web App

**Live app:** Vite React+TS at the repository root on Cloudflare Pages. HTDemucs runs directly in the browser (`src/separate/`). Charts come from imports (`.chart`, MIDI, `.sng`, Enchor, sheet image) or the built-in editor (`src/editor/`). The legacy Python `backend/` (audio-to-chart transcription) has been permanently removed.

| Concern | Technology |
|---------|------------|
| Web App | Vite, React, TypeScript (`src/`) — modular port of Phase 1 engine |
| Edge Functions | Cloudflare Pages Functions (`functions/`): `/api/geo`, `/enchor-api`, `/enchor-files` |
| Separation | In-browser HTDemucs (`demucs-web` + `onnxruntime-web` in a Web Worker) → `drums` + `no_drums` cached in IndexedDB |
| Charts | `.chart`, MIDI, `.sng`, Chorus Encore search, Gemini sheet image import, or built-in Studio editor |

### Phase 3 — Game and training modes

**Goal:** Turn the highway into a practice session: hit judging, a real kit mapping, and loops the drummer can slow down.

Shipped on top of the same JSON score contract:

1. **Web MIDI** with the Alesis Nitro Pro XL preset, GM extras, pad-learn stored in `localStorage`, and the keyboard fallback
2. **Judging** — Perfeito ≤ ±45 ms, Bom ≤ ±100 ms, Erro — plus combo, accuracy, and a rush/drag average (Correndo / Atrasando)
3. **A–B loop**, **50%–100% speed without pitch change**, **4-beat count-in**, and **piece filtering** for beginners

Bar-similarity clustering (16th-note matrices into Groove Verso / Refrão / Viradas) is still a later step. It will keep feeding `sections[]`.

### Phase 4 — Chart editor and export (`src/editor/`)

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

## Repository layout

```
.
├── functions/                     # Cloudflare Pages Functions: /api/geo, /enchor-api, /enchor-files
├── public/                        # Static assets, PWA manifest, _headers, _redirects
├── scripts/                       # Dev/fixture helper scripts
├── src/{audio,score,judge,input,render,engine,learn,separate,enchor,editor,studio,theme,ui}/
├── docs/DEPLOY.md
├── .cursor/skills/drum-rhythm-trainer/
├── AGENTS.md
└── README.md
```

## UI language

- Identifiers & comments: **English**
- Visible strings: **Brazilian Portuguese (PT-BR)** — e.g. Play/Pausar, Parar e Zerar, PERFEITO, CEDO, TARDE, ERRO, Ouvir Guia, Próxima Seção
