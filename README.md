# DrumTrainner

Browser-first drum rhythm trainer for electronic kits (Alesis Nitro Pro via Web MIDI), with keyboard fallback and three visual modes.

## Three-phase roadmap

| Phase | What it is | Where |
|-------|------------|--------|
| **1 — MVP** | Single-file trainer: `AudioContext` clock, MIDI/keyboard, hit judge, Rock Band 3D / Melodics / Partitura, infinite JSON presets | [`mvp-phase1/index.html`](mvp-phase1/index.html) |
| **2 — AI engine + Web App** | YouTube/upload → stems → JSON score; full app | `frontend/` (Vite React+TS), `backend/` (FastAPI + yt-dlp + Demucs `htdemucs` → `drums.wav` + `drumless.mp3` + BPM/bars + JSON transcription) |
| **3 — Smart training** | Bar similarity clustering → auto sections (Groove Verso, Refrão, Viradas); section loops + count-in; 50%–100% speed without pitch change | Builds on the same JSON score contract |

Permanent project rules live in [`.cursor/skills/drum-rhythm-trainer/`](.cursor/skills/drum-rhythm-trainer/SKILL.md).

## Play online (GitHub Pages — Phase 1)

**Public URL:** https://andrefog.github.io/DrumTrainner/

Root `index.html` redirects to [`mvp-phase1/`](https://andrefog.github.io/DrumTrainner/mvp-phase1/). Source on GitHub: branch **`main`**, folder **`/` (root)**.

If the URL still 404s, enable Pages once:

1. Open https://github.com/andrefog/DrumTrainner/settings/pages  
2. **Build and deployment → Source:** Deploy from a branch  
3. Branch: **`main`** · Folder: **`/ (root)`** · Save  

## Run Phase 1 MVP locally (HTTP)

Web MIDI does **not** work reliably from `file://`.

```bash
# from the repository root
python3 -m http.server 8080
```

Open [http://localhost:8080/mvp-phase1/](http://localhost:8080/mvp-phase1/).

## Run Phase 2 locally (frontend + backend)

### Backend (FastAPI)

```bash
cd backend
python3 -m virtualenv .venv   # or: python3 -m venv .venv
source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API: http://127.0.0.1:8000/api/health · docs: http://127.0.0.1:8000/docs

**Optional real Demucs separation** (large first-run model download):

```bash
pip install -r requirements-demucs.txt
# Prefer a CUDA torch wheel from https://pytorch.org if you have a GPU.
```

Without Demucs the API still works: **fixture jobs** always succeed, and URL/upload jobs use a **passthrough fallback** (source → `drums.wav`, silent `drumless.mp3` + librosa BPM/onset transcription).

System tools expected for the real / fallback pipeline: **ffmpeg** (and **yt-dlp** via pip for URLs). No API secrets are required for fixture mode.

Artifacts land in `backend/storage/` (gitignored). Committed offline demo score: `backend/fixtures/sample_score.json`.

### Frontend (Vite + React + TypeScript)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173/ — Vite proxies `/api` and `/storage` to the backend on port 8000.

**Demo without GPU/Demucs:** click **Carregar fixture** in the app (or `POST /api/jobs` with `{"source":"fixture"}`). Local presets under **Treino** also work fully offline.

### Useful API endpoints

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/capabilities` | Whether Demucs / yt-dlp / librosa are installed |
| `POST` | `/api/jobs` | JSON body: `{ "source": "fixture" \| "url", "url"?: "...", "forceFixture"?: bool }` |
| `POST` | `/api/jobs/upload` | multipart file upload |
| `GET` | `/api/jobs/{id}` | Job status / progress |
| `GET` | `/api/jobs/{id}/score` | Shared JSON score contract when `done` |
| `GET` | `/storage/{id}/…` | `drums.wav`, `drumless.mp3`, `score.json` |

## Controls (summary)

- **Play / Pausar** — start or pause transport (`AudioContext.currentTime` clock)
- **Parar e Zerar** — stop and reset score / combo
- **Treino** — built-in presets (Groove Verso, Rock + Virada, Hard Rock Ride, Música Completa)
- **BPM** 45–180 · **Latência** −100…+100 ms · **Zoom Temporal** 0.8x–2.0x (visible window only)
- **MIDI** device selector + last-note monitor
- Checkboxes: Metrônomo, Som ao bater, Ouvir Guia
- Visual mode switchable live: Rock Band 3D | Melodics | Partitura
- Keyboard fallback: Space kick, F/D snare, J/U hats, G/H/K toms, L ride, I crash

## Architecture highlights

- Single source of truth: `AudioContext.currentTime` + lookahead scheduler (~120 ms); `requestAnimationFrame` for rendering only
- Shared JSON score contract (`version`, `title`, `bpm`, `timeSignature`, `audio`, `sections[]`, `notes[]`)
- Code/identifiers in English; UI in Brazilian Portuguese (PT-BR)

## License

See repository owner for licensing terms.
