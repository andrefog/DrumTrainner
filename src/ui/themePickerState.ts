import type { ThemeId } from "../theme/types";

export type ThemePickerState = {
  readonly open: boolean;
  readonly previewId: ThemeId | null;
};

export type ThemePickerAction =
  | { readonly type: "toggle" }
  | { readonly type: "close" }
  | { readonly type: "preview"; readonly id: ThemeId | null }
  | { readonly type: "select" };

export const INITIAL_THEME_PICKER_STATE: ThemePickerState = {
  open: false,
  previewId: null,
};

/**
 * Pure state machine for `ThemePickerButton`:
 * - Starts closed with no preview.
 * - Hover/focus while open sets `previewId`.
 * - Closing (`Escape`, click outside, toggle close) or selecting always clears `previewId` to `null`.
 */
export function reduceThemePickerState(
  state: ThemePickerState,
  action: ThemePickerAction,
): ThemePickerState {
  switch (action.type) {
    case "toggle":
      return state.open ? { open: false, previewId: null } : { open: true, previewId: null };
    case "close":
    case "select":
      return state.open || state.previewId !== null
        ? { open: false, previewId: null }
        : state;
    case "preview":
      if (!state.open && action.id !== null) return state;
      return state.previewId === action.id ? state : { ...state, previewId: action.id };
  }
}
