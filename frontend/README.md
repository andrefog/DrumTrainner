# Frontend do DrumTrainner

App Vite + React + TypeScript publicado no Cloudflare Pages. A raiz do projeto no Pages é esta pasta.

```bash
npm ci
npm run dev
```

Abra http://localhost:5173/ . Não há proxy para o backend Python. O Vite só encaminha `/enchor-api` e `/enchor-files` para o Chorus Encore (os mesmos caminhos das Pages Functions em produção). Para desligar esse proxy local: `DRUMTRAINNER_ENCHOR_PROXY=0`.

A separação de bateria (HTDemucs) roda no navegador. O deploy está em [`docs/DEPLOY.md`](../docs/DEPLOY.md). O backend Python, que ainda estima BPM e gera a partitura a partir da stem de bateria, está descrito no [README da raiz](../README.md).
