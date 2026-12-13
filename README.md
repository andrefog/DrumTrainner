# DrumTrainner

Browser-first drum rhythm trainer for electronic kits (Alesis Nitro Pro via Web MIDI), with keyboard fallback and three visual modes.

## Three-phase roadmap

| Phase | What it is | Where |
|-------|------------|--------|
| **1 — MVP** | Single-file trainer: `AudioContext` clock, MIDI/keyboard, hit judge, Rock Band 3D / Melodics / Partitura, infinite JSON presets | [`mvp-phase1/index.html`](mvp-phase1/index.html) |
| **2 — AI engine + Web App** | YouTube/upload → **real Demucs stems** → JSON score from the **drums** stem; mixer UI | `frontend/` (Vite React+TS), `backend/` (FastAPI + yt-dlp + Demucs `htdemucs`) |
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

### Honest URL / upload processing

**Processar URL** and **Upload** require:

| Tool | Purpose |
|------|---------|
| **ffmpeg** | On PATH |
| **yt-dlp** | Via `requirements.txt` (URLs) |
| **librosa** | Drum-stem transcription |
| **Demucs `htdemucs`** *or* **Docker separation service** | Real stems: `drums`, `bass`, `other`, `vocals` + `drumless.mp3` |

If Demucs / the separation service / ffmpeg is missing, the job **fails** with clear PT-BR instructions. It does **not** silently load the fixture or invent a fake “song” score. Use **Carregar fixture** for the offline demo — that button is separate on purpose.

Artifacts land in `backend/storage/` (gitignored). Each job also persists **`job.json`** + **`request.json`** so status survives `uvicorn --reload`; incomplete jobs are re-queued on startup when possible (otherwise the UI shows a PT-BR “servidor reiniciou / job expirou” message — never raw `{"detail":...}`). Score `audio` contract:

```json
{
  "drums": "/storage/<id>/drums.wav",
  "bass": "/storage/<id>/bass.wav",
  "other": "/storage/<id>/other.wav",
  "vocals": "/storage/<id>/vocals.wav",
  "backing": "/storage/<id>/drumless.mp3"
}
```

Transcription always uses the **drums** stem. Piece labels come from **multi-band onset detection** + **soft template scores** (peak Hz, tonality, rolloff, ZCR) with **multi-label** emission for overlapping hits (kick/tom + hat). Still a practice sketch — not ADTOF-class:

- Kick+hat / floor-tom+hat can emit two pieces; three-way stacks are under-detected
- Hi-hat pedal vs stick, ghost notes, and cymbal identity are often wrong
- Timing is quantized to 16th notes (expressive microtiming is lost)
- UI shows a PT-BR note that transcription is **provisional**; the **stem mixer** is the reliable reference
- Regression: `backend/tests/test_sna_intro_transcription.py` (SNA-like floor tom + hat pedal)

### Frontend (Vite + React + TypeScript)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173/ — Vite proxies `/api` and `/storage` to the backend on port 8000.

**Mixer (PT-BR):** when the score `audio` object has stem URLs (Demucs job or multi-stem fixture), **Ouvir** / **Solo** for Voz, Guitarra/other, Baixo, Bateria guia become usable immediately. Stems decode into `AudioContext` and follow the transport clock. Defaults: accompaniment on, drums guide muted.

## Separar bateria no navegador

**Separar** runs Meta **HTDemucs** in the page through [`demucs-web`](https://github.com/timcsy/demucs-web) (MIT) and `onnxruntime-web` (WebGPU, WASM fallback). Inference stays in a Web Worker. The ONNX weights (~172 MB) are **not in this repo**. The first run downloads them from Hugging Face (`timcsy/demucs-web-onnx`) and stores them in the Cache API. Separated stems are stored in IndexedDB, keyed by the SHA-256 of the audio file, and are never uploaded.

The weights are released under **CC BY-NC 4.0** (non-commercial). Credit Meta Demucs / HTDemucs when you ship this.

Drop mp3, wav, m4a or flac. Audio is decoded to 44.1 kHz stereo. The player hears `no_drums` (bass + other + vocals). **Volume da bateria** starts at 0. **Mix completo** plays the original file. **Offset** (−10/−1/+1/+10 ms) is written to `song.json` `offsetMs`. Export stays a chart: `audio.drums` and `audio.no_drums` are names, not audio bytes.

Dev and `vite preview` send:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Those headers turn on `SharedArrayBuffer` so WASM can use more than one core. The model response from the Hugging Face CDN allows any origin (`Access-Control-Allow-Origin: *`), which is what COEP requires for a CORS fetch.

### Windows — try it

```powershell
git clone https://github.com/andrefog/DrumTrainner.git
cd DrumTrainner
git checkout main
cd frontend
npm install
npm run dev
```

Open http://localhost:5173/ , click **Separar**, drop a short clip. The badge shows **WebGPU** or **CPU (WASM)**. No Python install.

### Production headers

Cloudflare Pages, file `frontend/public/_headers` (or the site root):

```
/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
```

nginx or a Synology reverse proxy:

```
add_header Cross-Origin-Opener-Policy same-origin always;
add_header Cross-Origin-Embedder-Policy require-corp always;
```

Do not strip those headers on `index.html` or on `/ort/*.wasm`.

---

## Windows 11 — Demucs without compiling Rust (`sphn`)

`pip install demucs` on Windows often fails building **`sphn`** (needs Visual Studio C++ + Rust). Prefer one of these paths — **do not** install VS Build Tools only for DrumTrainner.

### Path A — `uv tool install demucs` (official Demucs Windows docs)

Uses Astral `uv`; avoids a broken local wheel build when possible.

```powershell
winget install --id=astral-sh.uv -e
winget install Gyan.FFmpeg
# Python 3.11 or 3.12 recommended (avoid 3.13+ for Demucs wheels)
cd backend
py -3.12 -m pip install --user virtualenv
py -3.12 -m virtualenv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
# Prefer uv's managed Demucs CLI + install into the same venv when wheels exist:
uv tool install demucs
pip install demucs
# Optional CUDA torch: see https://pytorch.org — then pip install demucs again if needed
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Check: http://127.0.0.1:8000/api/capabilities → `"demucs": true`, `"can_separate": true`.

### Path B — CPU torch from pytorch.org, then demucs (Python 3.11/3.12)

```powershell
cd backend
py -3.12 -m virtualenv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu
pip install demucs
```

If `sphn` starts compiling from source → **stop** and use Path A or C.

### Path C — Docker separation service (no local Demucs)

Best when pip cannot install Demucs on the host.

```powershell
# Docker Desktop running
cd <repo root>
docker compose up demucs --build
```

In the backend terminal:

```powershell
$env:SEPARATION_SERVICE_URL="http://127.0.0.1:8091"
cd backend
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

`GET /api/capabilities` should show `"separation_service": true`, `"can_separate": true`.

First separation downloads `htdemucs` weights inside the container (cached in a Docker volume).

### Useful API endpoints

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/capabilities` | Demucs / Docker / yt-dlp / ffmpeg / `can_separate` |
| `POST` | `/api/jobs` | `{ "source": "fixture" \| "url", "url"?: "..." }` |
| `POST` | `/api/jobs/upload` | multipart file upload |
| `GET` | `/api/jobs/{id}` | Job status / progress (`error` on hard failure) |
| `GET` | `/api/jobs/{id}/score` | Shared JSON score when `done` |
| `GET` | `/storage/{id}/…` | Stems + `score.json` |

## Controls (summary)

- **Play / Pausar** — start or pause transport (`AudioContext.currentTime` clock)
- **Parar e Zerar** — stop and reset score / combo
- **Treino** — built-in presets (Groove Verso, Rock + Virada, Hard Rock Ride, Música Completa)
- **BPM** 45–180 · **Latência** −100…+100 ms · **Zoom Temporal** 0.8x–2.0x (visible window only)
- **MIDI** device selector + last-note monitor
- Checkboxes: Metrônomo, Som ao bater, Ouvir Guia
- **Mixer** — mute/solo stems after Demucs jobs
- Visual mode switchable live: Rock Band 3D | Melodics | Partitura
- Keyboard fallback: Space kick, F/D snare, J/U hats, G/H/K toms, L ride, I crash

## Architecture highlights

- Single source of truth: `AudioContext.currentTime` + lookahead scheduler (~120 ms); `requestAnimationFrame` for rendering only
- Shared JSON score contract (`version`, `title`, `bpm`, `timeSignature`, `audio` stems, `sections[]`, `notes[]`)
- Code/identifiers in English; UI in Brazilian Portuguese (PT-BR)

## License

See repository owner for licensing terms.
