import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { emptyBook } from "../input/bindings";
import type { PlayerProfile, ProgressStore } from "../learn/progress";
import { defaultGlobalSettings } from "../prefs/globalSettings";
import { defaultPrefs } from "../profiles/prefs";
import { getAllThemes, getThemeById, type ThemeId } from "../theme/themes";
import { MASCOT_CATALOG } from "./mascot/art";
import { MascotPicker } from "./MascotPicker";
import { PROFILE_NAME_ARIA_LABEL, PROFILE_NAME_PLACEHOLDER, PROFILE_NAME_TITLE } from "./profileFormConstants";
import { ProfilePicker } from "./ProfilePicker";
import { SettingsDialog } from "./SettingsDialog";
import { ThemePickerButton, ThemePickerView } from "./ThemePickerButton";
import { INITIAL_THEME_PICKER_STATE, reduceThemePickerState } from "./themePickerState";

function findByTestId(node: ReactNode, testId: string): ReactElement<Record<string, unknown>> | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByTestId(child, testId);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement(node)) return null;
  const props = node.props as Record<string, unknown>;
  if (props["data-testid"] === testId) {
    return node as ReactElement<Record<string, unknown>>;
  }
  return findByTestId(props.children as ReactNode, testId);
}

function makeFakeStore(): ProgressStore {
  return {
    players: () => [],
    active: () => null,
    select: () => true,
    create: () => ({ ok: true as const, id: "p1" }),
    patchAppearance: () => ({ ok: true as const, id: "p1" }),
    delete: () => true,
  } as unknown as ProgressStore;
}

describe("Profile name input placeholder & accessibility", () => {
  it("uses exact generic placeholder 'Entre com seu nome...' with zero example names in Create Profile and Settings", () => {
    // 1. Create Profile modal (opens automatically when players is empty)
    const createHtml = renderToStaticMarkup(
      <ProfilePicker
        players={[]}
        activeId={null}
        store={makeFakeStore()}
        midiDevices={[]}
        midiSelectedId=""
        midiStatus="disconnected"
        themePlaying={false}
        themeMutedByVolume={false}
        onToggleThemeMusic={() => {}}
        onReadThemeFrequency={() => null}
        onOpenGlobalSettings={() => {}}
        onChange={() => {}}
        onDone={() => {}}
      />,
    );

    const createInputMatch = createHtml.match(/<input[^>]*aria-label="Nome do baterista"[^>]*>/);
    expect(createInputMatch).not.toBeNull();
    const createInput = createInputMatch![0];
    expect(createInput).toContain(`placeholder="${PROFILE_NAME_PLACEHOLDER}"`);
    expect(createInput).toContain(`title="${PROFILE_NAME_TITLE}"`);
    expect(createInput).toContain(`aria-label="${PROFILE_NAME_ARIA_LABEL}"`);
    expect(createInput).not.toContain("Ex.:");
    expect(createInput).not.toContain("Liz");
    expect(createInput).not.toContain("André");
    expect(createInput).not.toContain("Tomás");

    // 2. SettingsDialog ("Identidade e Visual do Perfil")
    const settingsHtml = renderToStaticMarkup(
      <SettingsDialog
        initialTab="profile"
        profileName="Baterista"
        mascotId="liz"
        experienceMode="adult"
        theme="studio-dark"
        startMode="silence"
        zoom={1.2}
        laneLayout="song"
        colored
        pro={false}
        countIn="classic"
        countInAnimation
        regionChoice="auto"
        regionLabel="Brasil"
        regionAutomatic
        festivity="off"
        visualEffects
        judgeDifficulty="baqueta"
        useUniversalStickingNotation
        leftHanded={false}
        autoStickingDefault={false}
        showGrooveCard
        bindingBook={emptyBook()}
        globalSettings={defaultGlobalSettings()}
        midiDevices={[]}
        midiSelectedId=""
        midiStatus="disconnected"
        midiMonitor="MIDI: —"
        lastMidiEvent={null}
        profileCount={1}
        onProfileName={() => {}}
        onMascot={() => {}}
        onExperienceMode={() => {}}
        onTheme={() => {}}
        onStartMode={() => {}}
        onZoom={() => {}}
        onLaneLayout={() => {}}
        onColored={() => {}}
        onPro={() => {}}
        onCountIn={() => {}}
        onCountInAnimation={() => {}}
        onRegion={() => {}}
        onFestivity={() => {}}
        onVisualEffects={() => {}}
        onJudgeDifficulty={() => {}}
        onUniversalStickingNotation={() => {}}
        onLeftHanded={() => {}}
        onAutoStickingDefault={() => {}}
        onShowGrooveCard={() => {}}
        onSelectMidiDevice={() => {}}
        onRefreshMidiDevices={() => {}}
        onPatchGlobalMidi={() => {}}
        onPatchGlobalAudio={() => {}}
        onPatchGlobalSystem={() => {}}
        onTestMetronome={() => {}}
        onTestSound={() => {}}
        onExportBackup={() => {}}
        onImportBackup={() => ({ ok: true, message: "" })}
        onClearCache={async () => ({ clearedStems: true, clearedModel: true })}
        onClose={() => {}}
      />,
    );

    const settingsInputMatch = settingsHtml.match(/<input[^>]*aria-label="Nome do baterista"[^>]*>/);
    expect(settingsInputMatch).not.toBeNull();
    const settingsInput = settingsInputMatch![0];
    expect(settingsInput).toContain(`placeholder="${PROFILE_NAME_PLACEHOLDER}"`);
    expect(settingsInput).toContain(`title="${PROFILE_NAME_TITLE}"`);
    expect(settingsInput).toContain(`aria-label="${PROFILE_NAME_ARIA_LABEL}"`);
    expect(settingsInput).not.toContain("Ex.:");
    expect(settingsInput).not.toContain("Liz");
    expect(settingsInput).not.toContain("André");
    expect(settingsInput).not.toContain("Tomás");
  });
});

describe("MascotPicker — purely visual grid without visible names", () => {
  it("renders illustrations and the random silhouette only, with zero visible mascot names below icons", () => {
    const html = renderToStaticMarkup(<MascotPicker value="liz" onChange={() => {}} />);

    // Extract visible text content (strip HTML tags)
    const visibleText = html.replace(/<[^>]+>/g, "").trim();
    expect(visibleText).toBe("");

    // Verify no mascot name or "Aleatório" is rendered visibly
    for (const item of MASCOT_CATALOG) {
      expect(visibleText).not.toContain(item.name);
      // Accessible aria-label still exists on the button for screen readers
      expect(html).toContain(`aria-label="Selecionar mascote ${item.name}"`);
    }
    expect(visibleText).not.toContain("Aleatório");
    expect(html).toContain('title="Escolher mascote aleatório"');
    expect(html).toContain('aria-label="Escolher mascote aleatório"');
    expect(html).toContain('data-mascot-option="liz"');
    expect(html).toContain('aria-pressed="true"');
  });
});

describe("ThemePickerButton — compact popover + hover live preview + clean reversion", () => {
  it("starts closed showing only the active theme trigger button without rendering the popover list", () => {
    const html = renderToStaticMarkup(
      <ThemePickerButton value="kids-sky" onChange={() => {}} />,
    );

    expect(html).toContain('data-component="theme-picker"');
    expect(html).toContain('data-open="0"');
    expect(html).toContain('data-testid="theme-picker-trigger"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain(getThemeById("kids-sky").label);
    // Popover must NOT be in the DOM while closed
    expect(html).not.toContain('data-testid="theme-picker-popover"');
    expect(html).not.toContain(getThemeById("kids-pink-pop").label);
    expect(html).not.toContain(getThemeById("studio-dark").label);
  });

  it("opens dynamically listing all themes from getAllThemes(), previews on mouseEnter, reverts on mouseLeave/Escape, and confirms on click", () => {
    const allThemes = getAllThemes();
    let committed: ThemeId = "kids-sky";
    let state = INITIAL_THEME_PICKER_STATE;
    const previewEvents: Array<ThemeId | null> = [];
    const onSelectSpy = vi.fn((next: ThemeId) => {
      committed = next;
    });

    const renderView = () =>
      ThemePickerView({
        value: committed,
        open: state.open,
        previewId: state.previewId,
        themes: allThemes,
        onToggle: () => {
          if (state.open) previewEvents.push(null);
          state = reduceThemePickerState(state, { type: "toggle" });
        },
        onPreview: (id) => {
          state = reduceThemePickerState(state, { type: "preview", id });
          previewEvents.push(id);
        },
        onSelect: (id) => {
          previewEvents.push(null);
          state = reduceThemePickerState(state, { type: "select" });
          onSelectSpy(id);
        },
      });

    // 1. Initially closed: trigger only, no popover
    let tree = renderView();
    expect(findByTestId(tree, "theme-picker-popover")).toBeNull();
    const trigger = findByTestId(tree, "theme-picker-trigger")!;
    expect(trigger.props["aria-expanded"]).toBe(false);

    // 2. Click trigger -> opens dynamic list with ALL themes from getAllThemes()
    (trigger.props.onClick as () => void)();
    expect(state.open).toBe(true);
    tree = renderView();
    const popover = findByTestId(tree, "theme-picker-popover")!;
    expect(popover).not.toBeNull();
    for (const theme of allThemes) {
      expect(findByTestId(tree, `theme-option-${theme.id}`)).not.toBeNull();
    }

    // 3. MouseEnter another theme -> triggers temporary live preview WITHOUT mutating committed value
    const pinkOption = findByTestId(tree, "theme-option-kids-pink-pop")!;
    (pinkOption.props.onMouseEnter as () => void)();
    expect(state.previewId).toBe("kids-pink-pop");
    expect(committed).toBe("kids-sky");
    expect(onSelectSpy).not.toHaveBeenCalled();
    expect(previewEvents[previewEvents.length - 1]).toBe("kids-pink-pop");

    // 4. MouseLeave popover -> immediately reverts preview to null, selected theme stays kids-sky
    tree = renderView();
    (findByTestId(tree, "theme-picker-popover")!.props.onMouseLeave as () => void)();
    expect(state.previewId).toBeNull();
    expect(committed).toBe("kids-sky");
    expect(previewEvents[previewEvents.length - 1]).toBeNull();

    // 5. Hover studio-dark then Escape (close) -> reverts cleanly and closes without changing selection
    tree = renderView();
    (findByTestId(tree, "theme-option-studio-dark")!.props.onMouseEnter as () => void)();
    expect(state.previewId).toBe("studio-dark");
    state = reduceThemePickerState(state, { type: "close" });
    expect(state.open).toBe(false);
    expect(state.previewId).toBeNull();
    expect(committed).toBe("kids-sky");

    // 6. Re-open and click studio-dark -> confirms new themeId, clears preview, and closes popover
    tree = renderView();
    (findByTestId(tree, "theme-picker-trigger")!.props.onClick as () => void)();
    tree = renderView();
    const darkOption = findByTestId(tree, "theme-option-studio-dark")!;
    (darkOption.props.onMouseEnter as () => void)();
    (darkOption.props.onClick as () => void)();

    expect(onSelectSpy).toHaveBeenCalledTimes(1);
    expect(onSelectSpy).toHaveBeenCalledWith("studio-dark");
    expect(committed).toBe("studio-dark");
    expect(state.open).toBe(false);
    expect(state.previewId).toBeNull();
  });
});

describe("ProfilePicker start screen cards — uniform start-menu appearance", () => {
  it("renders all profile cards identically regardless of each profile's chosen theme", () => {
    const allThemes = getAllThemes();
    const players: PlayerProfile[] = allThemes.map((theme, idx) => ({
      id: `p-${idx}`,
      name: `Baterista ${idx + 1}`,
      avatar: "star",
      mascotId: "liz",
      experienceMode: theme.category === "kids" ? "kids" : "adult",
      themeId: theme.id,
      kind: theme.category === "kids" ? "kid" : "adult",
      createdAt: "2026-04-10T12:00:00Z",
      prefs: { ...defaultPrefs(theme.category === "kids" ? "kid" : "adult"), theme: theme.id },
      lessons: {},
      songs: {},
      bestRuns: {},
      practiceDays: [],
      stickers: [],
      extraStageUnlocked: false,
    }));

    const html = renderToStaticMarkup(
      <ProfilePicker
        players={players}
        activeId={null}
        store={makeFakeStore()}
        midiDevices={[]}
        midiSelectedId=""
        midiStatus="disconnected"
        themePlaying={false}
        themeMutedByVolume={false}
        onToggleThemeMusic={() => {}}
        onReadThemeFrequency={() => null}
        onOpenGlobalSettings={() => {}}
        onChange={() => {}}
        onDone={() => {}}
      />,
    );

    const profileCards = html.match(/<article[^>]*class="start-card"[^>]*>/g) ?? [];
    expect(profileCards).toHaveLength(allThemes.length);
    for (const cardTag of profileCards) {
      expect(cardTag).not.toContain("style=");
      expect(cardTag).not.toContain("--card-");
      expect(cardTag).not.toContain("is-scheme-");
      expect(cardTag).not.toContain("is-cat-");
    }
    expect(html).not.toContain("--card-badge-");
    expect(html).not.toContain("--card-swatch-");
    expect(html).toContain('class="start-brand-logo"');
    expect(html).toContain('alt="DRUMTRAINER"');
  });
});
