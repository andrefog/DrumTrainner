import { groupBeamsByBeat, type BeamableNote } from "../notation/beamGroups";
import { drawFlamGraceNote } from "../notation/flamDraw";
import { formatHandLabel, isFootPiece } from "../notation/sticking";
import { DEFAULT_COLORS } from "../pieces/colors";
import { staffY } from "../render/staffDraw";
import type { ThemeDefinition } from "../theme/types";
import type { Note } from "../types/score";

const CYMBAL_VOICES = new Set(["hihat_closed", "hihat_open", "ride", "crash"]);

export type StudioStaffDrawInput = {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  notes: readonly Note[];
  beats: number;
  theme: ThemeDefinition;
  playheadBeat: number | null;
  showSticking: boolean;
  colored?: boolean;
};

function noteColor(note: Note, theme: ThemeDefinition, colored: boolean): string {
  if (!colored) return theme.staff.noteheadColor;
  return DEFAULT_COLORS[note.piece] ?? theme.staff.noteheadColor;
}

/**
 * Live 5-line staff for the active editor bar.
 * Colors come only from the in-memory ThemeDefinition (never getComputedStyle).
 */
export function drawStudioStaff(input: StudioStaffDrawInput): void {
  const { ctx, width, height, notes, beats, theme, playheadBeat, showSticking, colored = false } = input;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = theme.staff.paperBg;
  ctx.fillRect(0, 0, width, height);

  const gap = Math.max(10, Math.min(18, height * 0.12));
  const staffTop = Math.round((height - gap * 4) * 0.38);
  const left = 28;
  const right = width - 16;
  const span = Math.max(1, beats);

  ctx.strokeStyle = theme.staff.lineColor;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) {
    const y = staffTop + i * gap;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }

  ctx.strokeStyle = theme.staff.barLineColor;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(left, staffTop);
  ctx.lineTo(left, staffTop + 4 * gap);
  ctx.moveTo(right, staffTop);
  ctx.lineTo(right, staffTop + 4 * gap);
  ctx.stroke();

  ctx.fillStyle = theme.staff.barLineColor;
  ctx.fillRect(left + 8, staffTop + gap, 2.4, gap * 2);
  ctx.fillRect(left + 13, staffTop + gap, 2.4, gap * 2);

  const xForBeat = (beat: number) => left + 28 + ((right - left - 40) * beat) / span;

  if (playheadBeat != null && playheadBeat >= 0 && playheadBeat <= span) {
    const x = xForBeat(playheadBeat);
    ctx.strokeStyle = theme.staff.playheadColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, staffTop - 10);
    ctx.lineTo(x, staffTop + 4 * gap + 18);
    ctx.stroke();
  }

  const beamNotes: BeamableNote[] = [];

  for (const note of notes) {
    const x = xForBeat(note.t);
    const y = staffY(note.piece, staffTop, gap);
    const cymbal = CYMBAL_VOICES.has(note.piece);
    const color = noteColor(note, theme, colored);
    const stemDown = note.piece === "kick";
    const stemX = stemDown ? x - 5 : x + 5;
    const stemTop = stemDown ? y + gap * 2.4 : y - gap * 2.4;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.6;

    if (note.graceHand && note.piece !== "kick") {
      drawFlamGraceNote(ctx, x, y, 5.4, color, { cymbal, stemHeight: gap * 2.1 });
    }

    if (cymbal) {
      ctx.beginPath();
      ctx.moveTo(x - 5, y - 5);
      ctx.lineTo(x + 5, y + 5);
      ctx.moveTo(x + 5, y - 5);
      ctx.lineTo(x - 5, y + 5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(x, y, 5.4, 4.1, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(stemX, y);
    ctx.lineTo(stemX, stemTop);
    ctx.stroke();

    beamNotes.push({
      t: note.t,
      voice: note.piece,
      x,
      stemX,
      stemTop,
      stemDown,
    });

    if (showSticking && note.hand && !isFootPiece(note.piece) && note.piece !== "kick") {
      ctx.fillStyle = note.hand === "R" ? theme.staff.stickingR : theme.staff.stickingL;
      ctx.font = "700 11px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(formatHandLabel(note.hand), x, Math.max(12, y - gap * 1.55));
    }
  }

  ctx.strokeStyle = theme.staff.noteheadColor;
  ctx.lineWidth = 2.4;
  for (const group of groupBeamsByBeat(beamNotes, span)) {
    const first = group.notes[0];
    const last = group.notes[group.notes.length - 1];
    if (!first || !last) continue;
    ctx.beginPath();
    ctx.moveTo(first.stemX, first.stemTop);
    ctx.lineTo(last.stemX, last.stemTop);
    ctx.stroke();
    if (group.levels === 2) {
      const offset = first.stemDown ? -4 : 4;
      ctx.beginPath();
      ctx.moveTo(first.stemX, first.stemTop + offset);
      ctx.lineTo(last.stemX, last.stemTop + offset);
      ctx.stroke();
    }
  }
}
