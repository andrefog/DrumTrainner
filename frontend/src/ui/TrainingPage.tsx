import { DRILL_CATEGORIES, drillsIn } from "../train/drills";

export function TrainingPage({ onBack, onPick }: { onBack: () => void; onPick: (id: string) => void }) {
  return (
    <div className="drills" data-screen="drills">
      <header className="library-top">
        <button type="button" className="round-btn" aria-label="Voltar" onClick={onBack}>
          ←
        </button>
        <h1>Treinos</h1>
      </header>
      <div className="drill-grid">
        {DRILL_CATEGORIES.map((category) => (
          <section key={category.id} className="drill-panel">
            <h2>
              {category.title}
              <small>{category.subtitle}</small>
            </h2>
            <div className="drill-cards">
              {drillsIn(category.id).map((card) => (
                <button key={card.id} type="button" className="drill-card" onClick={() => onPick(card.id)}>
                  <strong>{card.title}</strong>
                  <span className="drill-badge">{card.badge}</span>
                  <span className="drill-meta">
                    {card.difficulty} · {card.bpm} BPM
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
