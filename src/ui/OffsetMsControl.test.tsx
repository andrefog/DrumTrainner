import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultGlobalSettings } from "../prefs/globalSettings";
import { MixerPanel } from "./MixerPanel";
import {
  OffsetMsControl,
  clampOffsetMs,
  formatRangeHint,
  parseOffsetDraft,
  sanitizeOffsetDraft,
  toggleDraftSign,
} from "./OffsetMsControl";
import { GlobalAudioTab } from "./settings/GlobalAudioTab";

describe("OffsetMsControl pure helpers", () => {
  it("sanitizes, parses, clamps, and flips signs without forcing intermediate drafts to 0", () => {
    expect(sanitizeOffsetDraft(" -44a6 ", true)).toBe("-446");
    expect(sanitizeOffsetDraft("-10", false)).toBe("10");
    expect(sanitizeOffsetDraft("", true)).toBe("");
    expect(sanitizeOffsetDraft("-", true)).toBe("-");

    expect(parseOffsetDraft("", true)).toBeNull();
    expect(parseOffsetDraft("-", true)).toBeNull();
    expect(parseOffsetDraft("+", true)).toBeNull();
    expect(parseOffsetDraft("-446", true)).toBe(-446);
    expect(parseOffsetDraft("-446", false)).toBeNull();
    expect(parseOffsetDraft("446", false)).toBe(446);

    expect(clampOffsetMs(2500, -2000, 2000)).toBe(2000);
    expect(clampOffsetMs(-9999, -300, 1000)).toBe(-300);
    expect(clampOffsetMs(446.4, -300, 1000)).toBe(446);

    expect(toggleDraftSign("446", 446, -300, 1000)).toEqual({ draft: "-300", commit: -300 });
    expect(toggleDraftSign("120", 120, -2000, 2000)).toEqual({ draft: "-120", commit: -120 });
    expect(toggleDraftSign("-120", -120, -2000, 2000)).toEqual({ draft: "120", commit: 120 });
    expect(toggleDraftSign("0", 0, -2000, 2000)).toEqual({ draft: "-", commit: null });
    expect(toggleDraftSign("", 0, -2000, 2000)).toEqual({ draft: "-", commit: null });
    expect(toggleDraftSign("-", 0, -2000, 2000)).toEqual({ draft: "", commit: null });

    expect(formatRangeHint(-2000, 2000)).toBe("-2000 a +2000 ms");
    expect(formatRangeHint(-300, 1000)).toBe("-300 a +1000 ms");
  });
});

describe("OffsetMsControl SSR markup & slider removal", () => {
  it("renders text-field stepper with inputMode=numeric, +/- toggle, reset, and -100/-10/+10/+100 without any range slider", () => {
    const html = renderToStaticMarkup(
      <OffsetMsControl
        label="Deslocamento"
        value={120}
        min={-2000}
        max={2000}
        onChange={() => {}}
      />,
    );

    expect(html).not.toContain('type="range"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('value="120"');
    expect(html).toContain("-2000 a +2000 ms");
    expect(html).toContain("+/−");
    expect(html).toContain("Zerar");
    expect(html).toContain("−100");
    expect(html).toContain("−10");
    expect(html).toContain("+10");
    expect(html).toContain("+100");
  });

  it("hides +/- button when min >= 0", () => {
    const html = renderToStaticMarkup(
      <OffsetMsControl label="Latência" value={0} min={0} max={1000} onChange={() => {}} />,
    );
    expect(html).not.toContain("+/−");
  });

  it("removes range sliders from MixerPanel (Sincronizar áudio) and GlobalAudioTab latency card", () => {
    const mixerHtml = renderToStaticMarkup(
      <MixerPanel
        difficulties={[]}
        difficulty="expert"
        tracks={[]}
        track={0}
        listenMode="song"
        listenOptions={[]}
        separatePhase="idle"
        separateDetail=""
        separateHint=""
        separateBlocked=""
        canSeparate={false}
        backingName=""
        audioOn
        offsetMs={-150}
        note=""
        error=""
        onDifficulty={() => {}}
        onTrack={() => {}}
        onListen={() => {}}
        onSeparate={() => {}}
        onLoad={() => {}}
        onOffset={() => {}}
        onTest={() => {}}
      />,
    );
    expect(mixerHtml).not.toContain('type="range"');
    expect(mixerHtml).toContain('data-component="offset-ms-control"');
    expect(mixerHtml).toContain('value="-150"');

    const audioHtml = renderToStaticMarkup(
      <GlobalAudioTab
        settings={defaultGlobalSettings().audio}
        onChange={() => {}}
        onTestMetronome={() => {}}
      />,
    );
    const firstCard = audioHtml.split("</section>")[0] ?? "";
    expect(firstCard).not.toContain('type="range"');
    expect(firstCard).toContain('data-component="offset-ms-control"');
    expect(firstCard).toContain("Cabo P2 / Alto-falante");
    expect(firstCard).toContain("Bluetooth");
    expect(firstCard).toContain("Desligar retorno sonoro dos pads no app (usar som do módulo)");
  });
});
