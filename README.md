# DrumTrainner

Browser-first drum rhythm trainer for electronic kits (Alesis Nitro Pro via Web MIDI), with keyboard fallback and three visual modes.

## Three-phase roadmap

| Phase | What it is | Where |
|-------|------------|--------|
| **1 — MVP** | Single-file trainer: `AudioContext` clock, MIDI/keyboard, hit judge, Rock Band 3D / Melodics / Partitura, infinite JSON presets | [`mvp-phase1/index.html`](mvp-phase1/index.html) |
| **2 — AI engine + Web App** | YouTube → stems → JSON score; full app | `frontend/` (Vite React+TS), `backend/` (FastAPI + yt-dlp + Demucs `htdemucs` → `drums.wav` + `drumless.mp3` + BPM/bars + JSON transcription) |
| **3 — Smart training** | Bar similarity clustering → auto sections (Groove Verso, Refrão, Viradas); section loops + count-in; 50%–100% speed without pitch change | Builds on the same JSON score contract |

Permanent project rules live in [`.cursor/skills/drum-rhythm-trainer/`](.cursor/skills/drum-rhythm-trainer/SKILL.md).

**This repository currently ships Phase 1 only.** `frontend/` and `backend/` are placeholders for later phases.

## Play online (GitHub Pages)

**Public URL (after Pages is enabled):** https://andrefog.github.io/DrumTrainner/

Root `index.html` redirects to [`mvp-phase1/`](https://andrefog.github.io/DrumTrainner/mvp-phase1/). Source on GitHub: branch **`main`**, folder **`/` (root)**.

If the URL still 404s, the repo owner must enable Pages once:

1. Open https://github.com/andrefog/DrumTrainner/settings/pages  
2. **Build and deployment → Source:** Deploy from a branch  
3. Branch: **`main`** · Folder: **`/ (root)`** · Save  

HTTPS + Web MIDI work in Chrome/Edge once the site is live.

## Run Phase 1 MVP locally (HTTP)

Web MIDI does **not** work reliably from `file://`. Prefer the Pages URL above, or serve over **localhost HTTP**.

```bash
# from the repository root
python3 -m http.server 8080
```

Then open:

[http://localhost:8080/mvp-phase1/](http://localhost:8080/mvp-phase1/)

Alternative:

```bash
npx --yes serve mvp-phase1 -p 8080
```

### Controls (summary)

- **Play / Pausar** — start or pause transport (`AudioContext.currentTime` clock)
- **Parar e Zerar** — stop and reset score / combo
- **Treino** — built-in presets (Groove Verso, Rock + Virada, Hard Rock Ride, Música Completa)
- **BPM** 45–180 · **Latência** −100…+100 ms · **Zoom Temporal** 0.8x–2.0x (visible window only)
- **MIDI** device selector + last-note monitor
- Checkboxes: Metrônomo, Som ao bater, Ouvir Guia
- Visual mode switchable live: Rock Band 3D | Melodics | Partitura
- Keyboard fallback (no kit needed): Space kick, F/D snare, J/U hats, G/H/K toms, L ride, I crash — see footer bar

## Architecture highlights

- Single source of truth: `AudioContext.currentTime` + lookahead scheduler (~120 ms); `requestAnimationFrame` for rendering only
- Shared JSON score contract (`version`, `title`, `bpm`, `timeSignature`, `audio`, `sections[]`, `notes[]`)
- Code/identifiers in English; UI in Brazilian Portuguese (PT-BR)

## License

See repository owner for licensing terms.
