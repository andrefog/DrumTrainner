import { laneIndex } from "../song/lanes";
import { secondsAtTick } from "../song/time";
import type { LaneId, NoteFlags, SongNote, TempoEvent, UnmappedNote } from "../song/types";

/**
 * Lane mapping onto the 8 DrumTrainner lanes
 * (Kick/Bumbo, Caixa, Chimbal, Tom A, Ride, Tom M, Crash, Surdo).
 *
 * General MIDI (channel 10), importer `gm-midi`:
 * | MIDI                         | Lane   | Flag                          |
 * | 35, 36                       | Kick   |                              |
 * | 37, 38, 40                   | Caixa  |                              |
 * | 42                           | Chimbal| closed                       |
 * | 44                           | Chimbal| pedal                        |
 * | 46                           | Chimbal| open                         |
 * | 48, 50                       | Tom A  |                              |
 * | 45, 47                       | Tom M  |                              |
 * | 41, 43                       | Surdo  |                              |
 * | 49, 52, 55, 57               | Crash  | cymbal                       |
 * | 51, 53, 59                   | Ride   | cymbal                       |
 * Any other note is listed in `unmapped` and is not placed on a lane.
 *
 * Clone Hero / YARG / Rock Band 4-lane and Pro:
 * | Gem                         | Tom     | Cymbal  |
 * | Kick, and 2× kick (Expert+) | Kick    | Kick    |
 * | Red                         | Caixa   | Caixa   |
 * | Yellow                      | Tom A   | Chimbal |
 * | Blue                        | Tom M   | Ride    |
 * | Green                       | Surdo   | Crash   |
 * In a Rock Band chart the kick gem is drawn orange — there is no separate
 * orange fret. That is the "orange/kick → Kick" case.
 *
 * .chart (Moonscraper): pads are toms unless a cymbal marker is on the same
 * tick (66 yellow, 67 blue, 68 green).
 * .mid PART DRUMS: pads are cymbals unless a tom marker covers the note
 * (110 yellow, 111 blue, 112 green). Markers use their note length, not
 * only the downbeat. 2× kick is MIDI 95 / .chart N 32 and is included only
 * on Expert+.
 *
 * 5-lane (Guitar Hero), reduced with the usual 5-lane → pro table:
 * | Gem              | Lane            |
 * | Kick / 2× kick   | Kick            |
 * | Red              | Caixa           |
 * | Yellow (cymbal)  | Chimbal         |
 * | Blue (tom)       | Tom M           |
 * | Orange (N 4)     | Crash           |
 * | Green (N 5)      | Surdo           |
 * Tom markers do nothing in 5-lane: the color already picks tom or cymbal.
 */

export type DrumFormat = "chart" | "mid";
export type DrumStyle = "4-lane" | "pro" | "5-lane";
export type Difficulty = "easy" | "medium" | "hard" | "expert" | "expert+";

export const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard", "expert", "expert+"];

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: "Fácil",
  medium: "Médio",
  hard: "Difícil",
  expert: "Expert",
  "expert+": "Expert+",
};

export const STYLE_LABELS: Record<DrumStyle, string> = {
  "4-lane": "4 pistas",
  pro: "Pro (pratos e tons)",
  "5-lane": "5 pistas",
};

type GemKind = "kick" | "kick2x" | "red" | "yellow" | "blue" | "green" | "orange" | "green5";

type DifficultyNotes = {
  kick2x: number;
  kick: number;
  red: number;
  yellow: number;
  blue: number;
  green: number;
  green5: number;
};

/** MIDI note numbers. Expert+ reuses the expert row and keeps kick2x. */
export const RB_NOTES: Record<Exclude<Difficulty, "expert+">, DifficultyNotes> = {
  easy: { kick2x: 59, kick: 60, red: 61, yellow: 62, blue: 63, green: 64, green5: 65 },
  medium: { kick2x: 71, kick: 72, red: 73, yellow: 74, blue: 75, green: 76, green5: 77 },
  hard: { kick2x: 83, kick: 84, red: 85, yellow: 86, blue: 87, green: 88, green5: 89 },
  expert: { kick2x: 95, kick: 96, red: 97, yellow: 98, blue: 99, green: 100, green5: 101 },
};

const TOM_MARKERS: Record<number, "yellow" | "blue" | "green"> = {
  110: "yellow",
  111: "blue",
  112: "green",
};

const CHART_CYMBAL: Record<number, "yellow" | "blue" | "green"> = {
  66: "yellow",
  67: "blue",
  68: "green",
};

/** Roll / overdrive / fill markers that are not drum hits. */
const MIDI_MARKERS = new Set([
  103, 105, 106, 109, 110, 111, 112, 116, 120, 121, 122, 123, 124, 126, 127,
]);

const GM_LANE: Record<number, { lane: LaneId; flags?: NoteFlags }> = {
  35: { lane: "kick" },
  36: { lane: "kick" },
  37: { lane: "snare" },
  38: { lane: "snare" },
  40: { lane: "snare" },
  42: { lane: "hihat" },
  44: { lane: "hihat", flags: { pedal: true } },
  46: { lane: "hihat", flags: { open: true } },
  48: { lane: "tom_a" },
  50: { lane: "tom_a" },
  45: { lane: "tom_m" },
  47: { lane: "tom_m" },
  41: { lane: "surdo" },
  43: { lane: "surdo" },
  49: { lane: "crash", flags: { cymbal: true } },
  52: { lane: "crash", flags: { cymbal: true } },
  55: { lane: "crash", flags: { cymbal: true } },
  57: { lane: "crash", flags: { cymbal: true } },
  51: { lane: "ride", flags: { cymbal: true } },
  53: { lane: "ride", flags: { cymbal: true } },
  59: { lane: "ride", flags: { cymbal: true } },
};

const GM_NAMES: Record<number, string> = {
  22: "Chimbal borda fechada",
  23: "Chimbal borda",
  24: "Pandeiro",
  26: "Chimbal borda aberta",
  27: "Conga grave slap",
  28: "Conga aguda",
  29: "Conga grave",
  31: "Baquetas",
  32: "Square click",
  33: "Metronome click",
  34: "Metronome bell",
  39: "Palmas",
  54: "Pandeiro",
  56: "Cowbell",
  58: "Vibraslap",
  60: "Bongo agudo",
  61: "Bongo grave",
  62: "Conga muda aguda",
  63: "Conga aberta aguda",
  64: "Conga grave",
  65: "Timbale agudo",
  66: "Timbale grave",
  67: "Agogô agudo",
  68: "Agogô grave",
  69: "Cabasa",
  70: "Maracas",
  73: "Guiro curto",
  74: "Guiro longo",
  75: "Claves",
  76: "Wood block agudo",
  77: "Wood block grave",
  80: "Cuíca muda",
  81: "Cuíca aberta",
  85: "Castanholas",
  87: "Surdo mudo",
};

export type RawHit = {
  tick: number;
  /** .chart fret, or MIDI note number. */
  value: number;
  velocity: number;
  durationTicks: number;
};

export function gmLane(note: number): { lane: LaneId; flags?: NoteFlags } | null {
  return GM_LANE[note] ?? null;
}

export function gmNoteLabel(note: number): string {
  return GM_NAMES[note] ?? `MIDI ${note}`;
}

export function isKnownChartFret(fret: number): boolean {
  if (fret >= 0 && fret <= 5) return true;
  if (fret === 32) return true;
  if (fret >= 34 && fret <= 38) return true;
  if (fret >= 40 && fret <= 44) return true;
  return fret === 66 || fret === 67 || fret === 68;
}

const KNOWN_RB_NOTES = new Set<number>(
  Object.values(RB_NOTES).flatMap((row) => [row.kick, row.kick2x, row.red, row.yellow, row.blue, row.green, row.green5]),
);

export function isKnownMidiDrum(note: number): boolean {
  return MIDI_MARKERS.has(note) || KNOWN_RB_NOTES.has(note);
}

export function detectDrumStyle(
  format: DrumFormat,
  values: Iterable<number>,
  ini?: { pro?: boolean; five?: boolean },
): { style: DrumStyle; warnings: string[] } {
  const warnings: string[] = [];
  const set = new Set(values);
  if (ini?.pro && ini?.five) {
    warnings.push(
      "song.ini marca pro_drums e five_lane_drums ao mesmo tempo. O tipo foi detectado pelas notas.",
    );
  } else if (ini?.five) {
    return { style: "5-lane", warnings };
  } else if (ini?.pro) {
    return { style: "pro", warnings };
  }

  const has5 = format === "chart"
    ? set.has(5)
    : [65, 77, 89, 101].some((note) => set.has(note));
  const hasProMarker = format === "chart"
    ? [66, 67, 68].some((note) => set.has(note))
    : [110, 111, 112].some((note) => set.has(note));

  if (hasProMarker) {
    if (has5) {
      warnings.push(
        "Marcadores pro e nota de 5ª pista no mesmo chart. Tratando como pro; a 5ª pista vira Surdo.",
      );
    }
    return { style: "pro", warnings };
  }
  if (has5) return { style: "5-lane", warnings };
  return { style: "4-lane", warnings };
}

export function styleMessage(format: DrumFormat, style: DrumStyle): string {
  if (style === "5-lane") {
    return "5 pistas: amarelo → Chimbal, azul → Tom M, laranja → Crash, verde → Surdo, vermelho → Caixa, bumbo → Kick.";
  }
  if (format === "chart" && style === "pro") {
    return "Pro (.chart): prato só com marcador 66/67/68; sem marcador, amarelo/azul/verde são tons.";
  }
  if (format === "mid" && style === "pro") {
    return "Pro (.mid): amarelo/azul/verde são pratos, salvo marcador de tom 110/111/112.";
  }
  if (format === "chart") {
    return "4 pistas (.chart): sem marcadores de prato, amarelo/azul/verde entraram como tons (Tom A, Tom M, Surdo).";
  }
  return "4 pistas (.mid): sem marcadores de tom, amarelo/azul/verde entraram como pratos (Chimbal, Ride, Crash).";
}

export type BuiltDrums = {
  notes: SongNote[];
  warnings: string[];
  unmapped: UnmappedNote[];
};

export function mapGeneralMidi(
  hits: RawHit[],
  resolution: number,
  tempos: TempoEvent[],
  offsetMs: number,
): BuiltDrums {
  const unmapped = new Map<number, number>();
  const notes: SongNote[] = [];
  for (const hit of hits) {
    if (hit.velocity <= 0) continue;
    const mapped = GM_LANE[hit.value];
    if (!mapped) {
      unmapped.set(hit.value, (unmapped.get(hit.value) ?? 0) + 1);
      continue;
    }
    notes.push(makeNote(hit.tick, mapped.lane, hit.velocity, mapped.flags, resolution, tempos, offsetMs));
  }
  return finish(notes, unmapped, 0, gmNoteLabel);
}

export function mapChartDrums(args: {
  format: DrumFormat;
  style: DrumStyle;
  difficulty: Difficulty;
  hits: RawHit[];
  /** When true, MIDI velocity 1 is a ghost and 127 is an accent. */
  dynamics: boolean;
  resolution: number;
  tempos: TempoEvent[];
  offsetMs: number;
}): BuiltDrums {
  if (args.format === "chart") return mapChartFrets(args);
  return mapMidiGems(args);
}

function mapChartFrets(args: {
  style: DrumStyle;
  difficulty: Difficulty;
  hits: RawHit[];
  resolution: number;
  tempos: TempoEvent[];
  offsetMs: number;
}): BuiltDrums {
  const include2x = args.difficulty === "expert+";
  const unmapped = new Map<number, number>();
  const byTick = new Map<number, RawHit[]>();
  for (const hit of args.hits) {
    if (!isKnownChartFret(hit.value)) {
      unmapped.set(hit.value, (unmapped.get(hit.value) ?? 0) + 1);
      continue;
    }
    const list = byTick.get(hit.tick);
    if (list) list.push(hit);
    else byTick.set(hit.tick, [hit]);
  }

  const notes: SongNote[] = [];
  let omitted = 0;
  for (const [tick, group] of byTick) {
    const cymbals = new Set<"yellow" | "blue" | "green">();
    const accents = new Set<string>();
    const ghosts = new Set<string>();
    const gems: GemKind[] = [];
    for (const hit of group) {
      const cymbal = CHART_CYMBAL[hit.value];
      if (cymbal) {
        cymbals.add(cymbal);
        continue;
      }
      const accent = modifierColor(hit.value, 34, args.style);
      if (accent) {
        accents.add(accent);
        continue;
      }
      const ghost = modifierColor(hit.value, 40, args.style);
      if (ghost) {
        ghosts.add(ghost);
        continue;
      }
      const gem = chartGem(hit.value, args.style);
      if (gem) gems.push(gem);
    }
    const hasKick = gems.includes("kick");
    for (const gem of gems) {
      if (gem === "kick2x") {
        if (!include2x || hasKick) {
          if (!include2x) omitted += 1;
          continue;
        }
      }
      const color = gemColor(gem);
      const flags: NoteFlags = {};
      if (color && accents.has(color)) flags.accent = true;
      if (color && ghosts.has(color)) flags.ghost = true;
      const placed = placeGem(gem, args.style, cymbalForChart(gem, cymbals, args.style));
      if (placed.cymbal) flags.cymbal = true;
      let velocity = 100;
      if (flags.ghost) velocity = 40;
      if (flags.accent) velocity = 127;
      notes.push(makeNote(tick, placed.lane, velocity, flags, args.resolution, args.tempos, args.offsetMs));
    }
  }
  return finish(notes, unmapped, omitted, (note) => `fret ${note}`);
}

function mapMidiGems(args: {
  style: DrumStyle;
  difficulty: Difficulty;
  hits: RawHit[];
  dynamics: boolean;
  resolution: number;
  tempos: TempoEvent[];
  offsetMs: number;
}): BuiltDrums {
  const row = args.difficulty === "expert+" ? RB_NOTES.expert : RB_NOTES[args.difficulty];
  const include2x = args.difficulty === "expert+";
  const markers = {
    yellow: [] as { tick: number; durationTicks: number }[],
    blue: [] as { tick: number; durationTicks: number }[],
    green: [] as { tick: number; durationTicks: number }[],
  };
  const unmapped = new Map<number, number>();
  let omitted = 0;
  const kicks = new Set<number>();
  const pending: { hit: RawHit; gem: GemKind }[] = [];

  for (const hit of args.hits) {
    if (hit.velocity <= 0) continue;
    const tom = TOM_MARKERS[hit.value];
    if (tom) {
      markers[tom].push({ tick: hit.tick, durationTicks: hit.durationTicks });
      continue;
    }
    if (!isKnownMidiDrum(hit.value)) {
      unmapped.set(hit.value, (unmapped.get(hit.value) ?? 0) + 1);
      continue;
    }
    const gem = midiGem(hit.value, row);
    if (!gem) continue;
    if (gem === "kick") kicks.add(hit.tick);
    pending.push({ hit, gem });
  }

  const notes: SongNote[] = [];
  for (const { hit, gem } of pending) {
    if (gem === "kick2x") {
      if (!include2x || kicks.has(hit.tick)) {
        if (!include2x) omitted += 1;
        continue;
      }
    }
    const tom = args.style === "5-lane" ? false : tomCovers(markers, gem, hit.tick);
    const placed = placeGem(gem, args.style, args.style === "5-lane" ? false : !tom);
    const flags: NoteFlags = {};
    if (placed.cymbal) flags.cymbal = true;
    if (args.dynamics && hit.velocity <= 1) flags.ghost = true;
    if (args.dynamics && hit.velocity >= 127) flags.accent = true;
    notes.push(makeNote(hit.tick, placed.lane, hit.velocity, flags, args.resolution, args.tempos, args.offsetMs));
  }
  if (args.style === "5-lane" && (markers.yellow.length || markers.blue.length || markers.green.length)) {
    // Reported by the caller via style; the notes themselves ignore markers.
  }
  return finish(notes, unmapped, omitted, gmNoteLabel);
}

function tomCovers(
  markers: Record<"yellow" | "blue" | "green", { tick: number; durationTicks: number }[]>,
  gem: GemKind,
  tick: number,
): boolean {
  const color = gem === "yellow" || gem === "blue" || gem === "green" ? gem : null;
  if (!color) return false;
  return markers[color].some((marker) => covers(marker, tick));
}

function covers(marker: { tick: number; durationTicks: number }, tick: number): boolean {
  if (marker.durationTicks <= 0) return marker.tick === tick;
  return tick >= marker.tick && tick < marker.tick + marker.durationTicks;
}

function midiGem(note: number, row: DifficultyNotes): GemKind | null {
  if (note === row.kick) return "kick";
  if (note === row.kick2x) return "kick2x";
  if (note === row.red) return "red";
  if (note === row.yellow) return "yellow";
  if (note === row.blue) return "blue";
  if (note === row.green) return "green";
  if (note === row.green5) return "green5";
  return null;
}

function chartGem(fret: number, style: DrumStyle): GemKind | null {
  if (fret === 0) return "kick";
  if (fret === 32) return "kick2x";
  if (fret === 1) return "red";
  if (fret === 2) return "yellow";
  if (fret === 3) return "blue";
  if (fret === 4) return style === "5-lane" ? "orange" : "green";
  if (fret === 5) return "green5";
  return null;
}

function modifierColor(fret: number, base: number, style: DrumStyle): string | null {
  const offset = fret - base;
  if (offset < 0 || offset > 4) return null;
  if (offset === 0) return "red";
  if (offset === 1) return "yellow";
  if (offset === 2) return "blue";
  if (offset === 3) return style === "5-lane" ? "orange" : "green";
  return "green5";
}

function gemColor(gem: GemKind): string | null {
  if (gem === "kick" || gem === "kick2x") return null;
  return gem;
}

function cymbalForChart(gem: GemKind, cymbals: Set<"yellow" | "blue" | "green">, style: DrumStyle): boolean {
  if (style === "5-lane") return false;
  if (gem === "yellow" || gem === "blue" || gem === "green") return cymbals.has(gem);
  return false;
}

function placeGem(gem: GemKind, style: DrumStyle, cymbal: boolean): { lane: LaneId; cymbal: boolean } {
  if (style === "5-lane") {
    switch (gem) {
      case "kick":
      case "kick2x":
        return { lane: "kick", cymbal: false };
      case "red":
        return { lane: "snare", cymbal: false };
      case "yellow":
        return { lane: "hihat", cymbal: true };
      case "blue":
        return { lane: "tom_m", cymbal: false };
      case "orange":
      case "green":
        // MIDI 100 is the 4th pad: green on 4-lane, orange cymbal on 5-lane.
        return { lane: "crash", cymbal: true };
      case "green5":
        return { lane: "surdo", cymbal: false };
    }
  }
  switch (gem) {
    case "kick":
    case "kick2x":
      return { lane: "kick", cymbal: false };
    case "red":
      return { lane: "snare", cymbal: false };
    case "yellow":
      return cymbal ? { lane: "hihat", cymbal: true } : { lane: "tom_a", cymbal: false };
    case "blue":
      return cymbal ? { lane: "ride", cymbal: true } : { lane: "tom_m", cymbal: false };
    case "green":
      return cymbal ? { lane: "crash", cymbal: true } : { lane: "surdo", cymbal: false };
    case "green5":
      return { lane: "surdo", cymbal: false };
    case "orange":
      return { lane: "crash", cymbal: true };
  }
}

function makeNote(
  tick: number,
  lane: LaneId,
  velocity: number,
  flags: NoteFlags | undefined,
  resolution: number,
  tempos: TempoEvent[],
  offsetMs: number,
): SongNote {
  const cleaned = flags && Object.keys(flags).length ? flags : undefined;
  const note: SongNote = {
    tick,
    time: secondsAtTick(tick, resolution, tempos, offsetMs / 1000),
    lane,
    velocity: Math.max(1, Math.min(127, Math.round(velocity))),
  };
  if (cleaned) note.flags = cleaned;
  return note;
}

function finish(
  notes: SongNote[],
  unmapped: Map<number, number>,
  omittedDoubleKick: number,
  labelFor: (note: number) => string,
): BuiltDrums {
  const merged = new Map<string, SongNote>();
  for (const note of notes) {
    const key = `${note.tick}:${note.lane}`;
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, note);
      continue;
    }
    prev.velocity = Math.max(prev.velocity, note.velocity);
    prev.flags = mergeFlags(prev.flags, note.flags);
    if (!prev.flags) delete prev.flags;
  }
  const list = [...merged.values()].sort((a, b) => {
    const tickDelta = (a.tick ?? 0) - (b.tick ?? 0);
    if (tickDelta !== 0) return tickDelta;
    return laneIndex(a.lane) - laneIndex(b.lane);
  });
  const unmappedNotes: UnmappedNote[] = [...unmapped.entries()]
    .map(([note, count]) => ({ note, count, label: labelFor(note) }))
    .sort((a, b) => a.note - b.note);
  const warnings: string[] = [];
  if (omittedDoubleKick > 0) {
    warnings.push(
      `${omittedDoubleKick} nota(s) de double kick (Expert+) foram omitidas. Escolha Expert+ para incluí-las.`,
    );
  }
  if (unmappedNotes.length) {
    const total = unmappedNotes.reduce((sum, item) => sum + item.count, 0);
    const preview = unmappedNotes
      .slice(0, 8)
      .map((item) => `${item.label ?? item.note} × ${item.count}`)
      .join(", ");
    const more = unmappedNotes.length > 8 ? "…" : "";
    warnings.push(
      `${total} nota(s) sem lane (${preview}${more}). Elas não foram descartadas em silêncio — a lista abaixo mostra cada uma.`,
    );
  }
  if (!list.length) warnings.push("Nenhuma nota importada nesta faixa.");
  return { notes: list, warnings, unmapped: unmappedNotes };
}

function mergeFlags(a: NoteFlags | undefined, b: NoteFlags | undefined): NoteFlags | undefined {
  const next: NoteFlags = { ...a, ...b };
  for (const key of Object.keys(next) as (keyof NoteFlags)[]) {
    if (!next[key]) delete next[key];
  }
  if (a?.accent || b?.accent) next.accent = true;
  if (a?.ghost || b?.ghost) next.ghost = true;
  if (a?.open || b?.open) next.open = true;
  if (a?.pedal || b?.pedal) next.pedal = true;
  if (a?.cymbal || b?.cymbal) next.cymbal = true;
  return Object.keys(next).length ? next : undefined;
}
