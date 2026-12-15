# Publicar o DrumTrainner no Cloudflare Pages

O plano gratuito serve. O site é estático (Vite) e a função `/api/geo` usa o país que a própria Cloudflare já conhece. Não há conta de terceiros nem banco.

Web MIDI só funciona em contexto seguro. O endereço `https://` do Pages serve. Não abra o build por `file://` nem por HTTP sem certificado.

## Pelo painel (integração Git)

1. Em [Cloudflare Pages](https://dash.cloudflare.com/), crie um projeto ligado a este repositório.
2. Raiz do projeto: `frontend`
3. Comando de build: `npm ci && npm run build`
4. Diretório de saída: `dist`
5. Variável opcional: `VITE_DEMUCS_MODEL_URL`, se o modelo HTDemucs não for o endereço padrão (Hugging Face). O arquivo passa de 25 MiB, então ele **não** entra no repositório. O app baixa o modelo na hora da separação.

O `frontend/public/_headers` vai junto no `dist`. Ele manda cache longo para `/assets` e `/ort` (arquivos com hash) e os cabeçalhos `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: require-corp`. Sem esses dois, o navegador não liga `SharedArrayBuffer` e o Demucs no navegador não usa threads.

O wasm do ONNX com WebGPU (`ort-wasm-simd-threaded.jsep.wasm`) passa de 25 MiB. O build não o copia. O padrão é baixá-lo de `https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/`, que responde com CORS. Para outro host (precisa enviar `Cross-Origin-Resource-Policy: cross-origin` ou CORS), defina `VITE_ORT_WASM_URL` com a pasta, barra no final. O modelo HTDemucs também fica de fora: `VITE_DEMUCS_MODEL_URL`.

O `frontend/public/_redirects` devolve `index.html` para caminhos desconhecidos. A função em `functions/` tem prioridade sobre esse fallback, então `/api/geo` não vira a página.

## Pela linha de comando

Na pasta `frontend`, com o Wrangler autenticado (`npx wrangler login`):

```bash
npm run build
npm run pages:deploy
```

O `wrangler.toml` aponta `pages_build_output_dir` para `dist`. O comando pede o nome do projeto na primeira vez.

## Função de região

`functions/api/geo.ts` responde `{ "country": "BR" }` (ou `null`) com `Cache-Control: private, max-age=86400`. Usa `request.cf.country`. Não grava nada.

No plano gratuito, Pages Functions permitem até 100.000 pedidos por dia. O app chama isso uma vez e guarda o país no navegador. Se o endpoint não existir (por exemplo no `npm run dev`), a região cai no idioma do navegador (`pt-BR` → Brasil, `pt-PT` → Portugal) e, se nem isso servir, em Outro.

## Tamanho dos arquivos

O limite do Pages é 25 MiB por arquivo. O build descarta o wasm JSEP e o asyncify, que passam desse tamanho, e aponta o runtime para `VITE_ORT_WASM_URL` (padrão: jsDelivr da versão 1.31.1). As folhas de sprite vão em WebP. O wasm menor do ONNX, em `dist/ort/`, cabe no limite. O modelo Demucs continua fora.
