import { COPY } from "../copy";
import { Mascot } from "./Mascot";
import { celebrateView } from "./playerMachine";

export function Party({
  lines,
  streak,
  onClose,
}: {
  lines: readonly string[];
  streak: number;
  onClose: () => void;
}) {
  const view = celebrateView();
  return (
    <div className="learn-party" data-screen="learn-party" data-mascot={view.mascot}>
      <div className="learn-confetti" aria-hidden="true">
        {["a", "b", "c", "d", "e", "f", "g"].map((id) => (
          <span key={id} />
        ))}
      </div>
      <Mascot mood={view.mascot} />
      <h1>{view.prompt}</h1>
      <p className="learn-streak">{COPY.trail.days(streak)}</p>
      {lines.length > 0 ? (
        <ul className="learn-loot">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
      <button type="button" className="learn-go" onClick={onClose}>
        {COPY.trail.close}
      </button>
    </div>
  );
}
