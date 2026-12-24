# Publicar o DrumTrainner no Cloudflare Pages

O plano gratuito serve. O projeto inteiro é um app estático Vite + Pages Functions na raiz do repositório. A função `/api/geo` usa o país que a própria Cloudflare já conhece. Não há servidor próprio, conta de terceiros nem banco.

Web MIDI só funciona em contexto seguro. O endereço `https://` do Pages serve. Não abra o build por `file://` nem por HTTP sem certificado.

## Pelo painel (integração Git)

1. Em [Cloudflare Pages](https://dash.cloudflare.com/), crie ou configure o projeto ligado a este repositório.
2. Raiz do projeto (*Root directory*): deixe em branco (ou `/`, raiz do repositório)
3. Comando de build: `npm ci && npm run build`
4. Diretório de saída: `dist`
5. Variável opcional: `VITE_DEMUCS_MODEL_URL`, se o modelo HTDemucs não for o endereço padrão (Hugging Face). O arquivo passa de 25 MiB, então ele **não** entra no repositório. O app baixa o modelo na hora da separação.

O `public/_headers` vai junto no `dist`. Ele manda cache longo para `/assets` e `/ort` (arquivos com hash) e os cabeçalhos `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: require-corp`. Sem esses dois, o navegador não liga `SharedArrayBuffer` e o Demucs no navegador não usa threads.

O wasm do ONNX com WebGPU (`ort-wasm-simd-threaded.jsep.wasm`) passa de 25 MiB. O build não o copia. O padrão é baixá-lo de `https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/`, que responde com CORS. Para outro host (precisa enviar `Cross-Origin-Resource-Policy: cross-origin` ou CORS), defina `VITE_ORT_WASM_URL` com a pasta, barra no final. O modelo HTDemucs também fica de fora: `VITE_DEMUCS_MODEL_URL`.

O `public/_redirects` devolve `index.html` para caminhos desconhecidos. A função em `functions/` tem prioridade sobre esse fallback, então `/api/geo`, `/enchor-api` e `/enchor-files` não viram a página. Não foi preciso alterar `_routes.json` (não existe) nem `_headers`: o CORP de mesma origem sai das próprias funções.

## Proxy do Enchor

A página manda `Cross-Origin-Embedder-Policy: require-corp`. `api.enchor.us` e `files.enchor.us` respondem com `Cross-Origin-Resource-Policy: same-origin`, e o navegador recusa essa leitura. No `npm run dev`, o Vite encaminha `/enchor-api` e `/enchor-files`. Em produção, as Pages Functions fazem o mesmo:

- `functions/enchor-api/[[path]].ts` → `https://api.enchor.us`
- `functions/enchor-files/[[path]].ts` → `https://files.enchor.us`

A lógica compartilhada está em `src/enchor/proxy.ts`. Só esses dois hosts são aceitos. Cookies não seguem. A busca (`POST`) sai com `Cache-Control: no-store`. Um download de arquivo com status 200 pode ficar em cache por um dia. A resposta sempre leva `Cross-Origin-Resource-Policy: same-origin`.

## Pela linha de comando

Na raiz do repositório, com o Wrangler autenticado (`npx wrangler login`):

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
