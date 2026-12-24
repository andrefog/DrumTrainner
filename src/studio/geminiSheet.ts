import { parseChartJson } from "./chartIo";
import { readGeminiApiKey } from "./geminiKeyStorage";
import type { ChartParseResult } from "./types";

export const GEMINI_SHEET_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_SHEET_ENDPOINT =
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_SHEET_MODEL}:generateContent`;

export const GEMINI_SHEET_PROMPT = `Transcribe this drum sheet music into DrumTrainer Chart JSON v1.0 only.
Return a single JSON object with:
version "1.0", title, artist, bpm (30-260), timeSignature [numerator, denominator],
sections [{id,name,startBar,endBar}],
notes [{bar, beat, voice, velocity, hand?, graceHand?}].
voice must be one of: kick, snare, hihat_closed, hihat_open, tom_high, tom_mid, tom_floor, ride, crash.
Use X noteheads as cymbals. Mark flams with graceHand R or L. Never put hand or graceHand on kick.
beat is quarter-note position inside the bar (0 = beat 1). velocity 1-127.
If the sheet uses triplets, keep beat positions on the triplet grid.
Do not wrap the JSON in markdown.`;

export const MISSING_GEMINI_KEY_MESSAGE =
  "Para importar imagem de partitura, configure sua chave gratuita do Gemini. JSON, MIDI e MusicXML funcionam sem chave.";

type GeminiResponse = {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  error?: { message?: string; status?: string; code?: number };
};

export function extractGeminiText(payload: GeminiResponse): string {
  return payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
}

export function parseGeminiVisionText(text: string): ChartParseResult {
  const trimmed = text.trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  if (!trimmed) return { ok: false, errors: ["O Gemini não devolveu uma partitura legível."] };
  try {
    return parseChartJson(JSON.parse(trimmed) as unknown);
  } catch {
    return { ok: false, errors: ["A resposta do Gemini não era um Chart JSON v1.0 válido."] };
  }
}

export function geminiHttpErrorMessage(status: number, payload?: GeminiResponse): string {
  const detail = payload?.error?.message?.trim();
  if (status === 401 || status === 403 || (status === 400 && (!detail || /api.?key/i.test(detail)))) {
    return "A chave do Gemini parece inválida. Abra Configurar chave e cole uma chave nova do Google AI Studio.";
  }
  if (status === 429) {
    return "O limite gratuito do Gemini foi atingido. Espere um pouco e tente de novo.";
  }
  return detail ? `Não foi possível ler a partitura: ${detail}` : "Não foi possível ler a imagem da partitura.";
}

export async function transcribeSheetImage(options: {
  mimeType: string;
  imageBase64: string;
  apiKey?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<ChartParseResult> {
  const apiKey = (options.apiKey ?? readGeminiApiKey())?.trim() ?? "";
  if (!apiKey) return { ok: false, errors: [MISSING_GEMINI_KEY_MESSAGE] };
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(GEMINI_SHEET_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: GEMINI_SHEET_PROMPT },
              { inline_data: { mime_type: options.mimeType, data: options.imageBase64 } },
            ],
          },
        ],
      }),
    });
    const payload = (await response.json()) as GeminiResponse;
    if (!response.ok) return { ok: false, errors: [geminiHttpErrorMessage(response.status, payload)] };
    return parseGeminiVisionText(extractGeminiText(payload));
  } catch {
    return { ok: false, errors: ["Falha ao falar com o Gemini. Verifique a conexão e tente de novo."] };
  }
}
