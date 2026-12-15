import { useState } from "react";
import {
  EXERCISE_CATEGORIES,
  filterExercises,
  type ExerciseCategory,
  type ExerciseLevel,
} from "../train/library";
import { CategoryArt } from "./kid/categoryArt";
import { KidCard } from "./kid/KidWidgets";
import { PatternPreview } from "./kid/PatternPreview";

const LEVELS: (ExerciseLevel | "all")[] = ["all", "Fácil", "Médio", "Difícil"];

export function TrainingPage({
  friendly,
  onBack,
  onPick,
}: {
  friendly: boolean;
  onBack: () => void;
  onPick: (id: string) => void;
}) {
  const [category, setCategory] = useState<ExerciseCategory | "all">("all");
  const [level, setLevel] = useState<ExerciseLevel | "all">("all");
  const cards = filterExercises(category, level);
  return (
    <div className="drills" data-screen="drills" data-friendly={friendly ? "1" : "0"}>
      <header className="library-top">
        <button type="button" className="round-btn" aria-label="Voltar" onClick={onBack}>
          ←
        </button>
        <h1>Treinos</h1>
      </header>
      <div className="category-bar" role="group" aria-label="Categoria">
        {EXERCISE_CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`category-btn${category === item.id ? " is-on" : ""}`}
            aria-pressed={category === item.id}
            onClick={() => setCategory((current) => (current === item.id ? "all" : item.id))}
          >
            <CategoryArt id={item.id} />
            <span>{friendly ? item.title : item.subtitle}</span>
          </button>
        ))}
      </div>
      <div className="choice-row" role="group" aria-label="Nível">
        {LEVELS.map((item) => (
          <button
            key={item}
            type="button"
            className={`choice${level === item ? " is-on" : ""}`}
            aria-pressed={level === item}
            onClick={() => setLevel(item)}
          >
            {item === "all" ? "Todos" : item}
          </button>
        ))}
      </div>
      {cards.length === 0 ? <p className="drill-empty">Nenhum treino com esse filtro.</p> : null}
      <div className="drill-grid">
        {cards.map((card) => (
          <KidCard
            key={card.id}
            className="drill-card"
            icon={friendly ? <CategoryArt id={card.category} /> : undefined}
            title={card.title}
            badge={<span aria-label={`${card.stars} de 3`}>{"★".repeat(card.stars)}</span>}
            meta={
              <>
                <span className="drill-badge">{card.badge}</span>
                <span className="drill-meta">
                  {card.difficulty} · {card.bpm} BPM · {card.meterLabel}
                </span>
                <PatternPreview notes={card.notes} />
              </>
            }
            onClick={() => onPick(card.id)}
          />
        ))}
      </div>
    </div>
  );
}
