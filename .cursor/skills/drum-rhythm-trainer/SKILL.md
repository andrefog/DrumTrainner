---
name: drum-rhythm-trainer
description: Permanent project rules for DrumTrainner — 3-phase roadmap, AudioContext sync, JSON score contract, Web MIDI (Alesis Nitro Pro), PT-BR UI, modular audio/MIDI/judge/render architecture. Use when building, reviewing, or extending any DrumTrainner phase.
---

# DrumTrainner — Project Skill

## When to use

Apply these rules for **every** DrumTrainner change: MVP HTML, React frontend, FastAPI backend, transcription, scoring UI, or training loops.

## Permanent project rules

### 1. Phased development

| Phase | Scope | Stack / location |
|-------|--------|------------------|
| **1 — MVP** | Single-file rhythm trainer: clock, MIDI/keyboard, hit judge, 3 visual modes, infinite loop presets | `mvp-phase1/index.html` only; no heavy deps |
| **2 — AI engine + Web App** | YouTube → stems → JSON score; full web app | Vite React+TS in `frontend/`; Python FastAPI + yt-dlp + Demucs `htdemucs` → `drums`/`bass`/`other`/`vocals` + `drumless.mp3`; transcription from **drums** stem; optional Docker separation service |
| **3 — Smart training** | Bar similarity → auto sections; section loops + count-in; 50%–100% speed without pitch change | Clustering on 16th-note matrices (cosine/Jaccard) → Groove Verso / Refrão / Viradas; time-stretch loops |
| **4 — Chart editor** | Grid editor, groove templates, undo, preview, export | `frontend/src/editor/`; JSON, `.chart`, and channel-10 MIDI round-trip through the existing importer |

**Do not** ship Phase 2/3 application code while Phase 1 is the active deliverable unless explicitly requested. Document the roadmap in `references/architecture-and-roadmap.md`.

### 2. High-precision sync

- **`AudioContext.currentTime` is the single source of truth** for musical time.
- Use a **lookahead scheduler (~100–140ms)** for metronome / guide / hit SFX scheduling.
- Use **`requestAnimationFrame`** only for rendering and UI animation.
- **NEVER** drive the game clock, note spawn, or hit windows with `setInterval` or `Date.now()`.

### 3. Single JSON score contract

Decouple the game engine and renderers from note origin (hand-authored presets, AI transcription, or imports). Every score must follow:

```json
{
  "version": 1,
  "title": "string",
  "bpm": 120,
  "timeSignature": [4, 4],
  "audio": { "drums": null, "backing": null },
  "sections": [
    { "id": "verse", "name": "Groove Verso", "startBar": 0, "barCount": 1, "kind": "groove" }
  ],
  "notes": [
    { "bar": 0, "t": 0.0, "piece": "kick", "vel": 100 }
  ]
}
```

- `t` is **beat position within the bar** (0 = beat 1), not wall-clock seconds.
- `piece` uses canonical IDs from the MIDI mapping reference.
- Engine converts bar+`t` → absolute `AudioContext` time using BPM and transport start.

### 4. Code standards

- **Code, identifiers, technical comments:** English.
- **User-facing UI copy:** Brazilian Portuguese (PT-BR).
- **Modular architecture (SOLID/DRY)** even inside the Phase 1 single file — separate modules/sections for:
  - Audio clock / scheduler
  - MIDI + keyboard input
  - Hit judge
  - Renderers (Rock Band 3D, Melodics, Partitura)
  - Score / infinite loop queue

## MIDI mapping

Canonical piece IDs, MIDI notes, keyboard fallbacks, Rock Band Pro colors, and staff placement live in:

`references/midi-mapping-alesis-nitro-pro.md`

## Architecture deep dive

Phases, sync model, score contract details, and folder layout: `references/architecture-and-roadmap.md`.

## Phase 1 checklist (quick)

- [x] Master clock = `AudioContext.currentTime` + lookahead scheduler
- [x] Infinite loop keeps ≥6 future bars queued; discards past notes
- [x] Web MIDI + keyboard; velocity 0 / noteOff filtered; ~25–30ms debounce per piece
- [x] Hit windows: Perfect ≤45ms, Early/Late ≤95ms, Miss >95ms
- [x] UI 100vh, no page scroll; modes switchable live
- [x] Local HTTP server required for Web MIDI (not `file://`)

## Phase 2 checklist (quick)

- [x] Vite React+TS frontend with modular audio / MIDI / judge / renderers
- [x] FastAPI jobs API: create / status / score + storage URLs
- [x] Pipeline wired: ingest → Demucs `htdemucs` (4 stems) or Docker service → BPM → JSON from drums stem (`sections[]` included)
- [x] Fixture path for demo without GPU/Demucs (`backend/fixtures/`) — explicit only; URL/upload fails hard without separation
- [x] Stem mixer (PT-BR) vs AudioContext; README documents Windows Demucs / Docker paths
- [x] README documents Phase 1 Pages + Phase 2 local run
