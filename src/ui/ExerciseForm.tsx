import { useState } from "react";
import { METERS, MAX_BARS } from "../editor/document";
import { createExercise, EXERCISE_DEFAULTS, TEMPLATES, type ExerciseInput, type TemplateId } from "../editor/templates";
import type { EditorDoc } from "../editor/types";

type Props = {
  onCreate: (doc: EditorDoc) => void;
  onCancel?: () => void;
};

export function ExerciseForm({ onCreate, onCancel }: Props) {
  const [draft, setDraft] = useState<ExerciseInput>(EXERCISE_DEFAULTS);

  function patch(partial: Partial<ExerciseInput>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  return (
    <form
      className="exercise-form"
      onSubmit={(event) => {
        event.preventDefault();
        onCreate(createExercise(draft));
      }}
    >
      <div>
        <h2>Criar exercício</h2>
        <p>Escolha o compasso, o andamento e um modelo. Dá para trocar qualquer nota depois.</p>
      </div>
      <label>
        Título
        <input
          value={draft.title}
          maxLength={80}
          onChange={(event) => patch({ title: event.target.value })}
        />
      </label>
      <label>
        Artista
        <input
          value={draft.artist}
          maxLength={80}
          placeholder="Opcional"
          onChange={(event) => patch({ artist: event.target.value })}
        />
      </label>
      <label>
        BPM
        <input
          type="number"
          min={40}
          max={320}
          value={draft.bpm}
          onChange={(event) => patch({ bpm: Number(event.target.value) })}
        />
      </label>
      <label>
        Compasso
        <select
          value={`${draft.numerator}/${draft.denominator}`}
          onChange={(event) => {
            const meter = METERS.find((item) => item.label === event.target.value);
            if (meter) patch({ numerator: meter.numerator, denominator: meter.denominator });
          }}
        >
          {METERS.map((meter) => (
            <option key={meter.label} value={meter.label}>
              {meter.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Compassos
        <input
          type="number"
          min={1}
          max={MAX_BARS}
          value={draft.bars}
          onChange={(event) => patch({ bars: Number(event.target.value) })}
        />
      </label>
      <fieldset>
        <legend>Modelo</legend>
        {TEMPLATES.map((template) => (
          <label key={template.id} className={`template-card${draft.template === template.id ? " on" : ""}`}>
            <input
              type="radio"
              name="template"
              value={template.id}
              checked={draft.template === template.id}
              onChange={() => patch({ template: template.id as TemplateId })}
            />
            <span>
              <strong>{template.label}</strong>
              <small>{template.detail}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="editor-actions">
        <button type="submit" className="btn primary">
          Criar exercício
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
