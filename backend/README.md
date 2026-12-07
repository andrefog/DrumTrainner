# DrumTrainner backend (Phase 2)

FastAPI pipeline: ingest → **Demucs `htdemucs` (4 stems)** → BPM from drums → JSON score from drums stem (multi-band onsets + template multi-label classification → canonical piece IDs; provisional — see root README).

```bash
python3 -m virtualenv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Separation

- **Local:** `pip install -r requirements-demucs.txt` (see root README for Windows — avoid building `sphn`).
- **Docker:** from repo root, `docker compose up demucs`, then  
  `export SEPARATION_SERVICE_URL=http://127.0.0.1:8091` (PowerShell: `$env:SEPARATION_SERVICE_URL="http://127.0.0.1:8091"`).

Without Demucs **and** without the Docker service, URL/upload jobs **fail** with PT-BR install hints. Fixture jobs always work:  
`curl -X POST localhost:8000/api/jobs -H 'Content-Type: application/json' -d '{"source":"fixture"}'`

Outputs under `storage/<job_id>/`: `drums.wav`, `bass.wav`, `other.wav`, `vocals.wav`, `drumless.mp3`, `score.json`, plus **`job.json`** / **`request.json`** so job status survives `uvicorn --reload`. On startup the API reloads those files and re-queues incomplete URL/fixture/upload jobs when possible; otherwise it marks them interrupted with a clear PT-BR message (no raw JSON `detail` in the UI).

See the root [README](../README.md) for the full Phase 2 + Windows runbook.
