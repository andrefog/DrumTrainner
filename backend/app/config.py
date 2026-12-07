from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_ROOT.parent
STORAGE_ROOT = BACKEND_ROOT / "storage"
FIXTURES_ROOT = BACKEND_ROOT / "fixtures"

STORAGE_ROOT.mkdir(parents=True, exist_ok=True)
FIXTURES_ROOT.mkdir(parents=True, exist_ok=True)

# Public URL prefixes served by FastAPI (proxied by Vite in dev).
API_PREFIX = "/api"
STORAGE_URL_PREFIX = "/storage"
