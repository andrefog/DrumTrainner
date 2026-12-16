# DrumTrainner

Treinador de bateria no navegador, para bateria eletrônica (Alesis Nitro Pro pelo Web MIDI), com teclado de reserva e três modos visuais.

O que está no ar é só o `frontend/` (Vite, React, TypeScript) no Cloudflare Pages. A separação HTDemucs roda no navegador. O backend Python continua no repositório porque o navegador ainda não cobre o fluxo inteiro — veja a seção abaixo.

Regras do projeto: [`.cursor/skills/drum-rhythm-trainer/`](.cursor/skills/drum-rhythm-trainer/SKILL.md).

## Produção

Cloudflare Pages, integração Git:

| Campo | Valor |
|-------|--------|
| Raiz | `frontend` |
| Build | `npm ci && npm run build` |
| Saída | `dist` |
| Funções | `frontend/functions/` |

Passo a passo, cabeçalhos COOP/COEP, `/api/geo` e o proxy do Enchor: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Rodar o frontend

```bash
cd frontend
npm ci
npm run dev
```

Abra http://localhost:5173/ . Web MIDI não funciona em `file://`.

O Vite encaminha `/enchor-api` → `https://api.enchor.us` e `/enchor-files` → `https://files.enchor.us`. Em produção, as Pages Functions usam os mesmos caminhos. Não há proxy para `localhost:8000`.

## Separar bateria no navegador

**Separar** roda o HTDemucs da Meta na página, via [`demucs-web`](https://github.com/timcsy/demucs-web) (MIT) e `onnxruntime-web` (WebGPU, com reserva em WASM). A inferência fica num Web Worker. Os pesos ONNX (cerca de 172 MB) **não estão neste repositório**. A primeira vez baixa do Hugging Face (`timcsy/demucs-web-onnx`) e guarda no Cache API. As stems ficam no IndexedDB, chaveadas pelo SHA-256 do arquivo, e não são enviadas para lugar nenhum.

Os pesos saem sob **CC BY-NC 4.0** (uso não comercial). Dê crédito ao Demucs / HTDemucs da Meta ao publicar.

Solte mp3, wav, m4a ou flac. O áudio é decodificado em 44,1 kHz estéreo. O player ouve `no_drums` (baixo + other + voz). **Volume da bateria** começa em 0. **Mix completo** toca o arquivo original. O **offset** (−10/−1/+1/+10 ms) vai para o `offsetMs` da música. A exportação continua sendo um chart: `audio.drums` e `audio.no_drums` são nomes, não os bytes.

O dev e o `vite preview` mandam:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Esses cabeçalhos ligam o `SharedArrayBuffer` para o WASM usar mais de um núcleo. A resposta do modelo no CDN do Hugging Face permite qualquer origem (`Access-Control-Allow-Origin: *`), que é o que o COEP exige num fetch CORS.

No Windows, clone o repositório, entre em `frontend`, rode `npm ci` e `npm run dev`. Abra http://localhost:5173/ , clique em **Separar** e solte um trecho curto. O selo mostra **WebGPU** ou **CPU (WASM)**. Não precisa de Python.

## Busca no Enchor

A busca de charts de bateria fala com o Chorus Encore pelos caminhos `/enchor-api` e `/enchor-files`, no dev e em produção. O proxy só aceita `api.enchor.us` e `files.enchor.us`, não encaminha cookies e marca a busca como não cacheável. O download de arquivo bem-sucedido pode ficar em cache por um dia.

## Backend Python (não vai para o Pages)

`backend/` fica. O navegador separa a música (`frontend/src/separate/`), mas **não** estima BPM a partir do áudio e **não** monta um chart tocável a partir da stem de bateria.

O que só existe no Python, encadeado em `backend/app/jobs.py`:

| Etapa | Onde |
|-------|------|
| BPM | `backend/app/pipeline/analyze.py` (`librosa.beat.beat_track`) e, de novo, a grade de `backend/app/pipeline/adt_transcribe.py` |
| Notas | `backend/app/pipeline/adt_transcribe.py` (ADTOF) com reserva em `backend/app/pipeline/transcribe.py` (onsets multibanda) |

No frontend, o BPM vem do chart importado, do MIDI ou do valor digitado. `frontend/src/audio/sync.ts` só alinha um chart que **já tem notas** ao áudio. Um mp3 sem chart vira stems para ouvir; as notas vêm de `.chart`, MIDI, `.sng`, Enchor ou do editor.

Para levar isso ao navegador, sem fazer nesta limpeza: um estimador de tempo na stem (equivalente ao `beat_track`, mais a fase do tempo forte) e um transcritor que emita `{bar, t, piece}` no contrato JSON que o app já toca. O ADTOF depende de PyTorch; a reserva heurística é NumPy/librosa. Não há essa análise em `frontend/src`.

### Subir a API local

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API: http://127.0.0.1:8000/api/health · docs: http://127.0.0.1:8000/docs

Processar URL ou upload exige ffmpeg, yt-dlp, librosa e Demucs local (`pip install -r requirements-demucs.txt`). Se a separação ou o ffmpeg faltarem, o job **falha** com instrução clara. Não carrega o fixture no lugar da música. O fixture é explícito: `POST /api/jobs` com `{"source":"fixture"}`.

Detalhes do pipeline e do Windows (evitar compilar o `sphn`): [`backend/README.md`](backend/README.md).

O `docker-compose.yml` da raiz foi removido. A imagem opcional continua descrita em `backend/services/demucs/`, mas não há mais compose para subir esse serviço. O `backend/README.md` ainda cita `docker compose up demucs`; esse comando não tem arquivo na raiz.

Artefatos em `backend/storage/` (no `.gitignore`). A transcrição usa a stem **drums** e o rótulo das peças ainda é provisório.

## Controles

- Play / pausa no relógio do `AudioContext`
- Treinos, editor de chart e importação (arquivo, pacote `.sng`, busca no Enchor)
- BPM, latência e velocidade sem mudar o tom, quando há áudio
- MIDI, metrônomo e guia
- Mixer das stems depois da separação no navegador
- Modos: Rock Band 3D, Melodics e partitura
- Teclado: espaço bumbo, F/D caixa, J/U chimbal, G/H/K tons, L ride, I crash

## Arquitetura

- Relógio: `AudioContext.currentTime` + agendador com lookahead (~120 ms). `requestAnimationFrame` só desenha.
- Contrato JSON (`version`, `title`, `bpm`, `timeSignature`, `audio`, `sections[]`, `notes[]`). `t` é o tempo dentro do compasso.
- Código e comentários em inglês. Texto da interface em português do Brasil.

## Licença

Consulte o dono do repositório.
