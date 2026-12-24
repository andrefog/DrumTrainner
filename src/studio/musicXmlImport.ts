import { applyAutoSticking, parseChartJson } from "./chartIo";
import { gmNoteToVoice } from "./gmMap";
import { CHART_VERSION, emptyChart, isStudioVoice, type ChartParseResult, type SongChartNote, type StudioVoiceId } from "./types";

const STEP_OCTAVE_TO_VOICE: Record<string, StudioVoiceId> = {
  F2: "kick",
  C3: "snare",
  G3: "hihat_closed",
  A3: "hihat_open",
  E3: "tom_high",
  D3: "tom_mid",
  A2: "tom_floor",
  F3: "ride",
  B3: "crash",
};

type XmlNode = {
  name: string;
  attrs: Record<string, string>;
  text: string;
  children: XmlNode[];
};

function parseXml(xml: string): XmlNode | null {
  const cleaned = xml.replace(/<\?xml[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  const root: XmlNode = { name: "root", attrs: {}, text: "", children: [] };
  const stack = [root];
  const token = /<\/?([A-Za-z0-9:_-]+)([^>]*)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  while ((match = token.exec(cleaned))) {
    if (match[3]) {
      stack[stack.length - 1].text += match[3];
      continue;
    }
    const name = match[1];
    const raw = match[0];
    if (raw.startsWith("</")) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const attr of match[2].matchAll(/([A-Za-z0-9:_-]+)="([^"]*)"/g)) attrs[attr[1]] = attr[2];
    const node: XmlNode = { name, attrs, text: "", children: [] };
    stack[stack.length - 1].children.push(node);
    if (!raw.endsWith("/>")) stack.push(node);
  }
  return root.children[0] ?? null;
}

function findAll(node: XmlNode, name: string, out: XmlNode[] = []): XmlNode[] {
  if (node.name === name) out.push(node);
  for (const child of node.children) findAll(child, name, out);
  return out;
}

function child(node: XmlNode, name: string): XmlNode | undefined {
  return node.children.find((item) => item.name === name);
}

function textOf(node: XmlNode | undefined): string {
  return node?.text.trim() ?? "";
}

function voiceFromNote(note: XmlNode): StudioVoiceId | null {
  const instrument = textOf(child(note, "instrument"));
  if (isStudioVoice(instrument)) return instrument;
  const midi = Number(textOf(child(note, "midi-unpitched")));
  if (Number.isFinite(midi)) {
    const mapped = gmNoteToVoice(midi);
    if (mapped) return mapped;
  }
  const unpitched = child(note, "unpitched");
  const step = (textOf(child(unpitched ?? note, "display-step")) || textOf(child(note, "step"))).toUpperCase();
  const octave = textOf(child(unpitched ?? note, "display-octave")) || textOf(child(note, "octave"));
  return STEP_OCTAVE_TO_VOICE[`${step}${octave}`] ?? null;
}

export function parseMusicXmlChart(xml: string, title = "MusicXML importado"): ChartParseResult {
  const root = parseXml(xml);
  if (!root) return { ok: false, errors: ["Não foi possível ler o MusicXML."] };
  const measures = findAll(root, "measure");
  if (!measures.length) return { ok: false, errors: ["O MusicXML não tem compassos."] };

  const workTitle = textOf(findAll(root, "work-title")[0]) || title;
  const chart = emptyChart(workTitle);
  const notes: SongChartNote[] = [];
  let divisions = 1;
  let pendingGrace: { bar: number; voice: StudioVoiceId } | null = null;

  measures.forEach((measure, bar) => {
    const attributes = child(measure, "attributes");
    if (attributes) {
      const nextDiv = Number(textOf(child(attributes, "divisions")));
      if (Number.isFinite(nextDiv) && nextDiv > 0) divisions = nextDiv;
      const time = child(attributes, "time");
      if (time) {
        const numerator = Number(textOf(child(time, "beats"))) || 4;
        const denominator = Number(textOf(child(time, "beat-type"))) || 4;
        if (bar === 0) chart.timeSignature = [numerator, denominator];
        chart.meters = [...(chart.meters ?? []), { bar, numerator, denominator }];
      }
    }
    const sound = findAll(measure, "sound")[0];
    const tempo = Number(sound?.attrs.tempo || textOf(findAll(measure, "per-minute")[0]));
    if (Number.isFinite(tempo) && tempo > 0) {
      const bpm = Math.max(30, Math.min(260, Math.round(tempo)));
      if (bar === 0) chart.bpm = bpm;
      chart.tempos = [...(chart.tempos ?? []), { bar, bpm }];
    }

    let cursor = 0;
    for (const note of measure.children.filter((item) => item.name === "note")) {
      const duration = Number(textOf(child(note, "duration"))) || 0;
      if (child(note, "rest")) {
        cursor += duration;
        continue;
      }
      const voice = voiceFromNote(note);
      const beat = cursor / Math.max(1, divisions);
      if (child(note, "grace")) {
        if (voice && voice !== "kick") pendingGrace = { bar, voice };
        continue;
      }
      if (child(note, "chord")) {
        if (voice) {
          notes.push({
            timeSec: 0,
            bar,
            beat: Math.round(((cursor - duration) / Math.max(1, divisions)) * 1000) / 1000,
            voice,
            velocity: 100,
          });
        }
        continue;
      }
      if (voice) {
        const written: SongChartNote = {
          timeSec: 0,
          bar,
          beat: Math.round(beat * 1000) / 1000,
          voice,
          velocity: 100,
        };
        if (pendingGrace && pendingGrace.bar === bar && pendingGrace.voice === voice) {
          written.graceHand = "L";
          written.hand = "R";
          pendingGrace = null;
        }
        notes.push(written);
      }
      cursor += duration;
    }
  });

  chart.notes = notes;
  chart.sections = [{ id: "sec_xml", name: chart.title, startBar: 0, endBar: Math.max(0, measures.length - 1) }];
  const validated = parseChartJson({ ...chart, version: CHART_VERSION });
  if (!validated.ok) return validated;
  return { ok: true, chart: applyAutoSticking(validated.chart) };
}

export async function parseMusicXmlFile(file: File): Promise<ChartParseResult> {
  return parseMusicXmlChart(await file.text(), file.name.replace(/\.(musicxml|xml)$/i, "") || "MusicXML importado");
}
