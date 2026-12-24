import { describe, expect, it } from "vitest";
import { encodeMidi } from "../import/encodeMidi";
import { passageToChart } from "./chartConvert";
import { buildLibrarySongs } from "./catalog";
import { parseChartJson } from "./chartIo";
import {
  addNote,
  cycleManualHand,
  duplicateBar,
  setBarBpm,
  setBarMeter,
  setBarSubdivision,
  toggleFlam,
} from "./editorOps";
import { parseMidiChart } from "./midiImport";
import { parseMusicXmlChart } from "./musicXmlImport";
import { quantizeRecordedHits } from "./recording";
import { openPracticeForkSession } from "./session";
import { barAtAbsoluteBeat, stepsForBar } from "./timing";
import { emptyChart, type StudioProfile } from "./types";
import { MemoryStorage } from "../learn/storage";
import { clearGeminiApiKey, hasGeminiApiKey, readGeminiApiKey, saveGeminiApiKey } from "./geminiKeyStorage";
import { MISSING_GEMINI_KEY_MESSAGE, geminiHttpErrorMessage, parseGeminiVisionText, transcribeSheetImage } from "./geminiSheet";

const profile: StudioProfile = { id: "p1", name: "Ana", experienceMode: "adult", themeId: "studio-light" };

describe("studio upgrades", () => {
  it("excludes official songs and locked Apex Strike from the default Estúdio catalog", () => {
    const defaultList = buildLibrarySongs([], profile, "adult");
    expect(defaultList).toHaveLength(0);
    expect(defaultList.every((song) => !song.official)).toBe(true);
    expect(defaultList.some((song) => song.title.includes("Apex Strike"))).toBe(false);
  });

  it("builds a copy-on-save draft from a practice passage", () => {
    const chart = passageToChart({
      title: "Groove Verso",
      bpm: 100,
      beatsPerBar: 4,
      beatUnit: 4,
      sourceStartBar: 0,
      sourceEndBar: 0,
      barCount: 1,
      notes: [{ bar: 0, beatInBar: 0, absBeat: 0, piece: "kick", vel: 110 }],
    });
    const session = openPracticeForkSession(chart, "Groove Verso");
    expect(session.kind).toBe("fork");
    expect(session.recordId).toBeNull();
    expect(session.chart.title).toContain("Minha versão");
    expect(session.chart.notes[0]?.voice).toBe("kick");
  });

  it("maps absolute playback beats back to the active bar", () => {
    let chart = emptyChart("Bars");
    chart = duplicateBar(chart, 0);
    expect(barAtAbsoluteBeat(chart, 0)).toBe(0);
    expect(barAtAbsoluteBeat(chart, 4.1)).toBe(1);
  });

  it("supports manual hands, flams, triplets, and mid-song meter/BPM", () => {
    let chart = addNote(emptyChart("Tech"), 0, 0, "snare");
    chart = cycleManualHand(chart, 0, 0, "snare");
    expect(chart.notes[0]?.hand === "R" || chart.notes[0]?.hand === "L").toBe(true);
    chart = toggleFlam(chart, 0, 0, "snare");
    expect(chart.notes[0]?.graceHand === "R" || chart.notes[0]?.graceHand === "L").toBe(true);
    chart = setBarSubdivision(chart, 0, "triplet");
    expect(stepsForBar(chart, 0)).toBe(12);
    chart = setBarMeter(chart, 1, 7, 8);
    chart = setBarBpm(chart, 1, 90);
    expect(chart.meters?.some((item) => item.bar === 1 && item.numerator === 7)).toBe(true);
    expect(chart.tempos?.some((item) => item.bar === 1 && item.bpm === 90)).toBe(true);
    const kick = addNote(chart, 0, 4, "kick");
    const kicked = cycleManualHand(kick, 0, 4, "kick");
    expect(kicked.notes.find((note) => note.voice === "kick")?.hand).toBeUndefined();
  });

  it("quantizes recorded keyboard/MIDI hits and overdubs without dropping existing notes", () => {
    const chart = addNote(emptyChart("Rec"), 0, 0, "kick", 100);
    const next = quantizeRecordedHits(chart, [
      { absBeat: 0.02, piece: "snare", velocity: 118 },
      { absBeat: 1.01, piece: "hihat_closed", velocity: 80 },
    ]);
    expect(next.notes.some((note) => note.voice === "kick")).toBe(true);
    expect(next.notes.some((note) => note.voice === "snare" && note.velocity === 118)).toBe(true);
    expect(next.notes.some((note) => note.voice === "hihat_closed")).toBe(true);
  });

  it("parses a channel-10 MIDI file into canonical voices and solves sticking", () => {
    const bytes = encodeMidi({
      ppq: 480,
      tempos: [{ tick: 0, bpm: 120 }],
      timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
      tracks: [
        {
          name: "Drums",
          notes: [
            { tick: 0, durationTicks: 120, note: 36, velocity: 110, channel: 9 },
            { tick: 480, durationTicks: 120, note: 38, velocity: 100, channel: 9 },
          ],
        },
      ],
    });
    const parsed = parseMidiChart(bytes, "MIDI teste");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.chart.notes.some((note) => note.voice === "kick" && note.hand == null)).toBe(true);
    expect(parsed.chart.notes.some((note) => note.voice === "snare" && (note.hand === "R" || note.hand === "L"))).toBe(true);
  });

  it("parses MusicXML grace notes as flams", () => {
    const xml = `<?xml version="1.0"?>
      <score-partwise>
        <work><work-title>Flam XML</work-title></work>
        <part>
          <measure number="1">
            <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
            <note><grace/><unpitched><display-step>C</display-step><display-octave>3</display-octave></unpitched></note>
            <note><unpitched><display-step>C</display-step><display-octave>3</display-octave></unpitched><duration>1</duration></note>
          </measure>
        </part>
      </score-partwise>`;
    const parsed = parseMusicXmlChart(xml);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.chart.notes[0]?.voice).toBe("snare");
    expect(parsed.chart.notes[0]?.graceHand === "R" || parsed.chart.notes[0]?.graceHand === "L").toBe(true);
  });

  it("stores, reads, and clears a BYOK Gemini key only in local storage", () => {
    const storage = new MemoryStorage();
    expect(hasGeminiApiKey(storage)).toBe(false);
    expect(saveGeminiApiKey("short", storage).ok).toBe(false);
    expect(saveGeminiApiKey("gemini-test-key-1234567890", storage).ok).toBe(true);
    expect(readGeminiApiKey(storage)).toBe("gemini-test-key-1234567890");
    expect(hasGeminiApiKey(storage)).toBe(true);
    clearGeminiApiKey(storage);
    expect(readGeminiApiKey(storage)).toBeNull();
  });

  it("asks for a Gemini key before image import and validates vision Chart JSON", async () => {
    const missing = await transcribeSheetImage({ mimeType: "image/png", imageBase64: "abc", apiKey: "" });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.errors[0]).toBe(MISSING_GEMINI_KEY_MESSAGE);

    const parsed = parseGeminiVisionText(`{
      "version": "1.0",
      "title": "Partitura",
      "artist": "",
      "bpm": 100,
      "timeSignature": [4, 4],
      "sections": [{ "id": "s", "name": "Intro", "startBar": 0, "endBar": 0 }],
      "notes": [
        { "bar": 0, "beat": 0, "voice": "kick", "velocity": 110 },
        { "bar": 0, "beat": 1, "voice": "snare", "velocity": 100, "hand": "L", "graceHand": "R" }
      ]
    }`);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.chart.notes.find((note) => note.voice === "kick")?.hand).toBeUndefined();
    expect(parsed.chart.notes.find((note) => note.voice === "snare")?.graceHand).toBe("R");

    expect(geminiHttpErrorMessage(403)).toMatch(/chave/i);
    expect(geminiHttpErrorMessage(429)).toMatch(/limite/i);

    const fetchImpl = (async (url: string, init?: RequestInit) => {
      expect(String(url)).toContain("models/gemini-3.5-flash-lite:generateContent");
      expect(String(init?.headers && (init.headers as Record<string, string>)["x-goog-api-key"])).toBe("gemini-test-key-1234567890");
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      version: "1.0",
                      title: "Visao",
                      artist: "",
                      bpm: 96,
                      timeSignature: [4, 4],
                      sections: [{ id: "s", name: "Intro", startBar: 0, endBar: 0 }],
                      notes: [{ bar: 0, beat: 0, voice: "snare", velocity: 100 }],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch;
    const vision = await transcribeSheetImage({
      mimeType: "image/png",
      imageBase64: "abc",
      apiKey: "gemini-test-key-1234567890",
      fetchImpl,
    });
    expect(vision.ok).toBe(true);
    const invalid = parseChartJson({ version: "1.0", title: "", bpm: 10, notes: [] });
    expect(invalid.ok).toBe(false);
  });
});
