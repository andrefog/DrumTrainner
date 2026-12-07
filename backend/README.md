# DrumTrainner backend (Phase 2)

FastAPI pipeline: ingest → (Demucs `htdemucs` or fallback) → BPM → JSON score.

```bash
python3 -m virtualenv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Optional Demucs/torch: `pip install -r requirements-demucs.txt` (large first-run model download).

Fixture demo (no GPU): `curl -X POST localhost:8000/api/jobs -H 'Content-Type: application/json' -d '{"source":"fixture"}'`

See the root [README](../README.md) for the full Phase 2 runbook.
