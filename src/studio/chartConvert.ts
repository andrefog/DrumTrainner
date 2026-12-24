import { isFootPiece } from "../notation/sticking";
import { beatAtMusicalSeconds, normalizeTempoMap, quartersPerBar, splitQuarter } from "../song/time";
import type { LaneId, NoteFlags, Song, SongNote, SongSection } from "../song/types";
import { parseSong } from "../song/validate";
import { songToScore } from "../song/toScore";
import type { Note, PieceId, Score, ScoreAudio, Section, SectionKind } from "../types/score";
import { resolveChartAudioUrl } from "./chartIo";
import { bpmForBar, meterForBar, tickAt, timeSecAt } from "./timing";
import {
  CHART_VERSION,
  MAX_BPM,
  MIN_BPM,
  beatsPerBar,
  chartBarCount,
  isStudioVoice,
  type SongChart,
  type SongChartNote,
  type SongChartSection,
  type StudioVoiceId,
} from "./types";
import type { WaitPassage } from "../engine/waitPassage";

const RESOLUTION = 480;

function clampChartBpm(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 120;
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(value)));
}

export function voiceToLaneAndFlags(voice: string): { lane: LaneId; flags?: NoteFlags } {
  switch (voice) {
    case "kick":
      return { lane: "kick" };
    case "snare":
      return { lane: "snare" };
    case "hihat_closed":
      return { lane: "hihat", flags: { cymbal: true } };
    case "hihat_open":
      return { lane: "hihat", flags: { cymbal: true, open: true } };
    case "hihat_pedal":
      return { lane: "hihat", flags: { cymbal: true, pedal: true } };
    case "tom_high":
      return { lane: "tom_a" };
    case "tom_mid":
      return { lane: "tom_m" };
    case "tom_floor":
      return { lane: "surdo" };
    case "ride":
      return { lane: "ride", flags: { cymbal: true } };
    case "crash":
      return { lane: "crash", flags: { cymbal: true } };
    default:
      return { lane: "snare" };
  }
}

export function laneToVoice(lane: LaneId, flags?: NoteFlags): StudioVoiceId {
  if (lane === "kick") return "kick";
  if (lane === "snare") return "snare";
  if (lane === "hihat") return flags?.open ? "hihat_open" : "hihat_closed";
  if (lane === "tom_a") return "tom_high";
  if (lane === "tom_m") return "tom_mid";
  if (lane === "surdo") return "tom_floor";
  if (lane === "ride") return "ride";
  return "crash";
}

function pieceToVoice(piece: PieceId): StudioVoiceId {
  if (isStudioVoice(piece)) return piece;
  return "hihat_closed";
}

function sectionKind(type: string | undefined): SectionKind {
  if (type === "chorus" || type === "fill" || type === "groove") return type;
  return "other";
}

export function chartToSong(chart: SongChart): Song {
  const num = chart.timeSignature[0] || 4;
  const den = chart.timeSignature[1] || 4;
  const offsetSec = Number.isFinite(chart.audio?.offsetSec) ? (chart.audio?.offsetSec ?? 0) : 0;
  const offsetMs = Math.round(offsetSec * 1000);
  const drumlessUrl = resolveChartAudioUrl(chart.audio?.drumlessUrl);
  const fullMixUrl = resolveChartAudioUrl(chart.audio?.fullMixUrl);

  const notes: SongNote[] = chart.notes
    .map((note) => {
      const { lane, flags } = voiceToLaneAndFlags(note.voice);
      const tick = tickAt(chart, note.bar, note.beat, RESOLUTION);
      const time = Math.round((timeSecAt(chart, note.bar, note.beat) + offsetSec) * 1000) / 1000;
      const out: SongNote = {
        tick,
        time,
        lane,
        velocity: Math.max(1, Math.min(127, Math.round(note.velocity || 100))),
      };
      if (flags) out.flags = flags;
      if (!isFootPiece(note.voice) && note.voice !== "kick" && (note.hand === "R" || note.hand === "L")) {
        out.hand = note.hand;
      }
      if (!isFootPiece(note.voice) && note.voice !== "kick" && (note.graceHand === "R" || note.graceHand === "L")) {
        out.graceHand = note.graceHand;
      }
      return out;
    })
    .sort((a, b) => (a.tick ?? 0) - (b.tick ?? 0) || a.lane.localeCompare(b.lane));

  const sections: SongSection[] = chart.sections.map((section) => ({
    tick: Math.max(0, tickAt(chart, section.startBar, 0, RESOLUTION)),
    name: section.name,
  }));

  const bars = chartBarCount(chart);
  const baseBpm = clampChartBpm(chart.bpm);
  const tempo = [{ tick: 0, bpm: baseBpm }];
  const timeSignatures = [{ tick: 0, numerator: num, denominator: den }];
  for (let bar = 0; bar < bars; bar++) {
    const tick = tickAt(chart, bar, 0, RESOLUTION);
    const bpm = clampChartBpm(bpmForBar(chart, bar));
    if (tempo[tempo.length - 1]?.bpm !== bpm) tempo.push({ tick, bpm });
    const meter = meterForBar(chart, bar);
    const lastMeter = timeSignatures[timeSignatures.length - 1];
    if (!lastMeter || lastMeter.numerator !== meter[0] || lastMeter.denominator !== meter[1]) {
      timeSignatures.push({ tick, numerator: meter[0], denominator: meter[1] });
    }
  }

  const safeTitle = chart.title.trim() || "Sem título";
  const candidate: Song = {
    version: 1,
    title: safeTitle,
    artist: chart.artist,
    resolution: RESOLUTION,
    offsetMs,
    tempo,
    timeSignatures,
    notes,
  };
  if (drumlessUrl || fullMixUrl) {
    candidate.audio = {
      backing: drumlessUrl,
      no_drums: drumlessUrl,
      mix: fullMixUrl,
    };
  }
  if (sections.length) candidate.sections = sections;

  const parsed = parseSong(candidate);
  if (!parsed.ok) {
    throw new Error(`Chart inválido (${safeTitle}): ${parsed.errors.join("; ")}`);
  }
  return parsed.song;
}

export function chartToScore(chart: SongChart): Score {
  const score = songToScore(chartToSong(chart));
  const sections: Section[] = chart.sections.map((section) => ({
    id: section.id,
    name: section.name,
    startBar: section.startBar,
    barCount: Math.max(1, section.endBar - section.startBar + 1),
    kind: sectionKind(section.type),
  }));
  const safeTitle = chart.title.trim() || "Sem título";
  return {
    ...score,
    title: chart.artist ? `${chart.artist} — ${safeTitle}` : safeTitle,
    bpm: chart.bpm,
    timeSignature: [beatsPerBar(chart.timeSignature), 4],
    audio: chartPlaybackAudio(chart),
    sections: sections.length ? sections : score.sections,
  };
}

export function chartPlaybackAudio(chart: SongChart): ScoreAudio {
  return {
    drums: null,
    backing: resolveChartAudioUrl(chart.audio?.drumlessUrl),
  };
}

export function scoreToChart(score: Score, artist = ""): SongChart {
  const bpm = clampChartBpm(score.bpm);
  const title = (score.title || "Sem título").trim() || "Sem título";
  const beats = score.timeSignature[0] || 4;
  const notes: SongChartNote[] = score.notes.map((note, index) => {
    const voice = pieceToVoice(note.piece);
    const timeSec = Math.round((((note.bar * beats + note.t) * 60) / bpm) * 1000) / 1000;
    const out: SongChartNote = {
      id: `n${index}`,
      timeSec,
      bar: note.bar,
      beat: note.t,
      voice,
      velocity: Math.max(1, Math.min(127, Math.round(note.vel ?? 100))),
    };
    if (voice !== "kick" && (note.hand === "R" || note.hand === "L")) out.hand = note.hand;
    if (voice !== "kick" && (note.graceHand === "R" || note.graceHand === "L")) out.graceHand = note.graceHand;
    return out;
  });
  notes.sort((a, b) => a.bar - b.bar || a.beat - b.beat || a.voice.localeCompare(b.voice));
  const lastBar = notes.reduce((max, note) => Math.max(max, note.bar), 0);
  const sections: SongChartSection[] = (score.sections.length ? score.sections : [{ id: "sec_main", name: title, startBar: 0, barCount: lastBar + 1, kind: "groove" as const }]).map(
    (section) => ({
      id: section.id,
      name: section.name.trim() || "Seção",
      type: section.kind,
      startBar: section.startBar,
      endBar: section.startBar + Math.max(1, section.barCount) - 1,
    }),
  );
  const backing = score.audio.backing;
  return {
    version: CHART_VERSION,
    title,
    artist,
    bpm,
    timeSignature: [score.timeSignature[0] || 4, score.timeSignature[1] || 4],
    audio: backing ? { drumlessUrl: backing, offsetSec: 0 } : undefined,
    sections,
    notes,
  };
}

export function songToChart(song: Song): SongChart {
  const bpm = clampChartBpm(song.tempo[0]?.bpm ?? 120);
  const signature = song.timeSignatures[0] ?? { numerator: 4, denominator: 4 };
  const bpb = quartersPerBar(signature.numerator, signature.denominator);
  const spans = normalizeTempoMap(song.tempo, song.resolution);
  const offsetSec = Number.isFinite(song.offsetMs) ? song.offsetMs / 1000 : 0;
  const notes: SongChartNote[] = [];
  for (let index = 0; index < song.notes.length; index++) {
    const note = song.notes[index]!;
    const quarter =
      note.tick != null
        ? note.tick / song.resolution
        : beatAtMusicalSeconds((note.time ?? 0) - offsetSec, spans);
    if (!Number.isFinite(quarter)) continue;
    const { bar, t } = splitQuarter(quarter, bpb);
    if (bar < 0) continue;
    const beat = Math.round(t * 1000) / 1000;
    const voice = laneToVoice(note.lane, note.flags);
    const out: SongChartNote = {
      id: `n${index}`,
      timeSec: Math.round((((bar * bpb + beat) * 60) / bpm) * 1000) / 1000,
      bar,
      beat,
      voice,
      velocity: Math.max(1, Math.min(127, Math.round(note.velocity || 100))),
    };
    if (voice !== "kick" && (note.hand === "R" || note.hand === "L")) out.hand = note.hand;
    if (voice !== "kick" && (note.graceHand === "R" || note.graceHand === "L")) out.graceHand = note.graceHand;
    notes.push(out);
  }
  notes.sort((a, b) => a.bar - b.bar || a.beat - b.beat || a.voice.localeCompare(b.voice));
  const lastBar = notes.reduce((max, note) => Math.max(max, note.bar), 0);
  const sections: SongChartSection[] = (song.sections ?? []).map((section, index) => {
    const startBar = Math.max(0, splitQuarter(section.tick / song.resolution, bpb).bar);
    return {
      id: `sec_${index}`,
      name: section.name.replace(/^section\s+/i, "").trim() || "Seção",
      startBar,
      endBar: startBar,
    };
  });
  for (let i = 0; i < sections.length; i++) {
    const next = sections[i + 1];
    sections[i].endBar = next
      ? Math.max(sections[i].startBar, next.startBar - 1)
      : Math.max(sections[i].startBar, lastBar);
  }
  const title = (song.title || "Sem título").trim() || "Sem título";
  if (!sections.length) {
    sections.push({ id: "sec_main", name: title, startBar: 0, endBar: lastBar });
  }
  const drumless = song.audio?.no_drums ?? song.audio?.backing ?? null;
  const mix = song.audio?.mix ?? null;
  return {
    version: CHART_VERSION,
    title,
    artist: (song.artist || "").trim(),
    bpm,
    timeSignature: [signature.numerator || 4, signature.denominator || 4],
    audio:
      drumless || mix
        ? {
            drumlessUrl: drumless,
            fullMixUrl: mix,
            offsetSec,
          }
        : undefined,
    sections,
    notes,
  };
}

export function notesForBar(chart: SongChart, bar: number): Note[] {
  return chart.notes
    .filter((note) => note.bar === bar)
    .map((note) => {
      const out: Note = {
        bar: note.bar,
        t: note.beat,
        piece: note.voice,
        vel: note.velocity,
      };
      if (note.voice !== "kick" && note.hand) out.hand = note.hand;
      if (note.voice !== "kick" && note.graceHand) out.graceHand = note.graceHand;
      return out;
    });
}

export function passageToChart(passage: WaitPassage): SongChart {
  const bpm = clampChartBpm(passage.bpm);
  const title = (passage.title || "Treino").trim() || "Treino";
  const beatsPerBarCount = passage.beatsPerBar || 4;
  const notes: SongChartNote[] = passage.notes.map((note, index) => {
    const voice = isStudioVoice(note.piece) ? note.piece : "hihat_closed";
    const out: SongChartNote = {
      id: `p${index}`,
      timeSec: Math.round((((note.bar * beatsPerBarCount + note.beatInBar) * 60) / bpm) * 1000) / 1000,
      bar: note.bar,
      beat: note.beatInBar,
      voice,
      velocity: Math.max(1, Math.min(127, Math.round(note.vel || 100))),
    };
    if (voice !== "kick" && (note.hand === "R" || note.hand === "L")) out.hand = note.hand;
    if (voice !== "kick" && (note.graceHand === "R" || note.graceHand === "L")) out.graceHand = note.graceHand;
    return out;
  });
  return {
    version: CHART_VERSION,
    title,
    artist: "",
    bpm,
    timeSignature: [beatsPerBarCount, passage.beatUnit || 4],
    sections: [{ id: "sec_passage", name: title, startBar: 0, endBar: Math.max(0, passage.barCount - 1) }],
    notes,
  };
}
