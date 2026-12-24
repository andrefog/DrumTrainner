import { parseMidiBytes } from "../import/midiFile";
import { applyAutoSticking, parseChartJson } from "./chartIo";
import { gmNoteToVoice } from "./gmMap";
import { beatFromStep, stepsForBar } from "./timing";
import { CHART_VERSION, emptyChart, type ChartParseResult, type SongChart, type SongChartNote } from "./types";

export function parseMidiChart(data: Uint8Array, title = "MIDI importado"): ChartParseResult {
  let parsed;
  try {
    parsed = parseMidiBytes(data);
  } catch {
    return { ok: false, errors: ["Não foi possível ler o arquivo MIDI."] };
  }

  const drumTracks = parsed.tracks.filter((track) => track.channel === 9 || /drum/i.test(track.name));
  const tracks = drumTracks.length ? drumTracks : parsed.tracks;
  const hits = tracks.flatMap((track) => track.notes);
  if (!hits.length) return { ok: false, errors: ["O arquivo MIDI não tem notas de bateria."] };

  const opening = parsed.timeSignatures[0] ?? { tick: 0, numerator: 4, denominator: 4 };
  const bpm = parsed.tempos[0]?.bpm ?? 120;
  const chart: SongChart = {
    ...emptyChart(title),
    bpm: Math.max(30, Math.min(260, Math.round(bpm))),
    timeSignature: [opening.numerator || 4, opening.denominator || 4],
    meters: parsed.timeSignatures.map((event) => ({
      bar: Math.max(0, Math.floor(event.tick / parsed.ppq / ((opening.numerator || 4) * (4 / (opening.denominator || 4))))),
      numerator: event.numerator,
      denominator: event.denominator,
    })),
    tempos: parsed.tempos.map((event) => ({
      bar: Math.max(0, Math.floor(event.tick / parsed.ppq / 4)),
      bpm: Math.max(30, Math.min(260, Math.round(event.bpm))),
    })),
    notes: [],
  };

  const notes: SongChartNote[] = [];
  for (const hit of hits) {
    const voice = gmNoteToVoice(hit.value);
    if (!voice) continue;
    const quarters = hit.tick / parsed.ppq;
    const located = locateTick(chart, quarters);
    const steps = stepsForBar(chart, located.bar);
    const step = Math.round((located.beat / Math.max(0.001, located.beats)) * steps);
    notes.push({
      timeSec: 0,
      bar: located.bar,
      beat: beatFromStep(Math.max(0, Math.min(steps - 1, step)), chart, located.bar),
      voice,
      velocity: Math.max(1, Math.min(127, hit.velocity)),
    });
  }
  chart.notes = notes;
  const validated = parseChartJson({ ...chart, version: CHART_VERSION });
  if (!validated.ok) return validated;
  return { ok: true, chart: applyAutoSticking(validated.chart) };
}

function locateTick(chart: SongChart, quarters: number): { bar: number; beat: number; beats: number } {
  let remaining = Math.max(0, quarters);
  let bar = 0;
  while (bar < 512) {
    const meter = chart.meters?.filter((item) => item.bar <= bar).at(-1);
    const numerator = meter?.numerator ?? chart.timeSignature[0] ?? 4;
    const denominator = meter?.denominator ?? chart.timeSignature[1] ?? 4;
    const beats = numerator * (4 / denominator);
    if (remaining < beats - 1e-6) return { bar, beat: remaining, beats };
    remaining -= beats;
    bar += 1;
  }
  return { bar, beat: 0, beats: 4 };
}

export async function parseMidiFile(file: File): Promise<ChartParseResult> {
  const name = file.name.replace(/\.(mid|midi)$/i, "") || "MIDI importado";
  return parseMidiChart(new Uint8Array(await file.arrayBuffer()), name);
}
