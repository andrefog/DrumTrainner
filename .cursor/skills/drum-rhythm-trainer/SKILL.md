---
name: drum-rhythm-trainer
description: Permanent project rules for DrumTrainner — 3-phase roadmap, AudioContext sync, JSON score contract, Web MIDI (Alesis Nitro Pro), PT-BR UI, modular audio/MIDI/judge/render architecture. Use when building, reviewing, or extending any DrumTrainner phase.
---

# DrumTrainner — Project Skill

## When to use

Apply these rules for **every** DrumTrainner change: Vite React+TS app, Cloudflare Pages Functions, scoring UI, chart import/editor, or training loops.

## Permanent project rules

### 1. Phased development

| Phase | Scope | Stack / location |
|-------|--------|------------------|
| **1 — MVP** | Single-file rhythm trainer. Removed from the repo; the behavior lives in the Vite app. | was `mvp-phase1/index.html` |
| **2 — In-browser stems + Web App** | Live browser-only app: in-browser HTDemucs, chart import (`.chart`, MIDI, `.sng`, Enchor, sheet image), trainer. Python backend was removed. | Vite React+TS at repository root (`src/`, `functions/`, Cloudflare Pages) |
| **3 — Smart training** | Section loops + count-in; 50%–100% speed without pitch change; Wait Mode + Call-and-Response + BPM Auto | `src/engine/`, `src/learn/`, `src/ui/wait/` |
| **4 — Chart editor** | Grid editor, groove templates, undo, preview, export | `src/editor/`; JSON, `.chart`, and channel-10 MIDI round-trip through the existing importer |

The project is **100% browser-first** (Vite + Cloudflare Pages Functions at the repository root). Document the roadmap in `references/architecture-and-roadmap.md`.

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

- [x] Vite React+TS app at repository root with modular audio / MIDI / judge / renderers
- [x] In-browser HTDemucs (`src/separate/`) and stem mixer on `AudioContext`
- [x] Removed obsolete Python audio-to-chart backend; charts come from imports (`.chart`, MIDI, `.sng`, Enchor, sheet image) or the built-in editor
