import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeMidi } from "../src/import/encodeMidi.ts";

const out = join(dirname(fileURLToPath(import.meta.url)), "../src/import/fixtures");

const hit = (tick: number, note: number, velocity: number, channel: number, durationTicks = 60) => ({
  tick,
  durationTicks,
  note,
  velocity,
  channel,
});

writeFileSync(
  join(out, "gm-tempo-triplet.mid"),
  encodeMidi({
    ppq: 480,
    tempos: [
      { tick: 0, bpm: 120 },
      { tick: 960, bpm: 60 },
    ],
    timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
    tracks: [
      {
        name: "Drums",
        notes: [
          hit(0, 36, 100, 9),
          hit(0, 38, 100, 9),
          hit(160, 38, 90, 9),
          hit(320, 38, 80, 9),
          hit(480, 42, 100, 9),
          hit(960, 46, 100, 9),
          hit(1440, 51, 110, 9),
          hit(1440, 31, 100, 9),
        ],
      },
      {
        name: "Piano",
        notes: [hit(0, 60, 80, 0, 480), hit(0, 64, 80, 0, 480), hit(0, 67, 80, 0, 480)],
      },
    ],
  }),
);

writeFileSync(
  join(out, "rb-tempo-triplet.mid"),
  encodeMidi({
    ppq: 480,
    tempos: [
      { tick: 0, bpm: 120 },
      { tick: 1920, bpm: 90 },
    ],
    timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
    texts: [{ tick: 0, text: "ENABLE_CHART_DYNAMICS" }],
    tracks: [
      {
        name: "PART DRUMS",
        notes: [
          hit(0, 96, 100, 9),
          hit(0, 98, 100, 9),
          hit(480, 97, 127, 9),
          hit(960, 110, 100, 9, 480),
          hit(960, 98, 100, 9),
          hit(1120, 98, 100, 9),
          hit(1280, 98, 100, 9),
          hit(1920, 112, 100, 9, 30),
          hit(1920, 99, 100, 9),
          hit(1920, 100, 100, 9),
          hit(1920, 95, 100, 9),
          hit(2400, 98, 1, 9),
          hit(2400, 36, 80, 9),
        ],
      },
      {
        name: "Keys",
        notes: [hit(0, 60, 70, 0, 240), hit(240, 64, 70, 0, 240), hit(480, 67, 70, 0, 240)],
      },
    ],
  }),
);
