# Demucs separation microservice — preferred Windows path when pip/sphn fails.
# Build from repo root: docker compose build demucs
FROM python:3.11-slim-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /svc

COPY backend/services/demucs/requirements.txt /svc/requirements.txt
RUN pip install --no-cache-dir -r /svc/requirements.txt

COPY backend/services/demucs/app.py /svc/app.py

ENV TORCH_HOME=/data/torch_cache
VOLUME ["/data"]

EXPOSE 8091
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8091"]
