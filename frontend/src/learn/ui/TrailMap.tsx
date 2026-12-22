import { SantaHat } from "../../seasonal/SantaHat";
import { COPY } from "../copy";
import type { SessionSnapshot } from "../session";
import { Badge } from "./Badge";
import { Mascot } from "./Mascot";
import { Stars } from "./Stars";
import { CloseIcon } from "../../ui/toolIcons";
import type { TrailModel } from "./trail";

export type TrailPane = "path" | "medals" | "stickers";

export function TrailMap({
  model,
  pane,
  session,
  onPane,
  onPlay,
  onClose,
  onRest,
  accessory = null,
}: {
  model: TrailModel;
  pane: TrailPane;
  session: SessionSnapshot;
  onPane: (pane: TrailPane) => void;
  onPlay: (lessonId: string) => void;
  onClose: () => void;
  onRest: () => void;
  accessory?: "hat" | null;
}) {
  return (
    <div className="learn-home" data-pane={pane}>
      <header className="learn-top">
        <button type="button" className="learn-chip icon-action-btn" aria-label={COPY.trail.close} title={COPY.trail.close} onClick={onClose}>
          <CloseIcon />
        </button>
        <span className="mascot-wrap">
          <Mascot mood="idle" />
          {accessory === "hat" ? <SantaHat /> : null}
        </span>
        <div className="learn-hello">
          <h1>{COPY.trail.hello(model.name)}</h1>
          <p className="learn-streak" aria-label={COPY.debug.streak(model.streak)}>
            {COPY.trail.days(model.streak)}
          </p>
        </div>
        <button type="button" className="learn-chip" onClick={onRest}>
          {COPY.trail.rest}
        </button>
      </header>
      <p className="learn-banner">{session.phase === "wrap-up" || session.phase === "done" ? session.message : COPY.trail.pick}</p>
      <nav className="learn-tabs" aria-label={COPY.trail.path}>
        <Tab id="path" pane={pane} onPane={onPane}>{COPY.trail.path}</Tab>
        <Tab id="medals" pane={pane} onPane={onPane}>{COPY.trail.medals}</Tab>
        <Tab id="stickers" pane={pane} onPane={onPane}>{COPY.trail.stickers}</Tab>
      </nav>
      <div className="learn-scroll">
        {pane === "path" ? <Path model={model} onPlay={onPlay} /> : null}
        {pane === "medals" ? <Gallery model={model} /> : null}
        {pane === "stickers" ? <Album model={model} /> : null}
      </div>
    </div>
  );
}

function Tab({
  id,
  pane,
  onPane,
  children,
}: {
  id: TrailPane;
  pane: TrailPane;
  onPane: (pane: TrailPane) => void;
  children: string;
}) {
  return (
    <button type="button" className="learn-tab" aria-pressed={pane === id} onClick={() => onPane(id)}>
      {children}
    </button>
  );
}

function Path({ model, onPlay }: { model: TrailModel; onPlay: (lessonId: string) => void }) {
  return (
    <div className="trail">
      {model.units.map((unit) => (
        <section key={unit.id} className="trail-unit" data-unit={unit.id} data-unlocked={unit.unlocked ? "1" : "0"}>
          <h2>{unit.title}</h2>
          <div className="trail-nodes">
            {unit.nodes.map((node) => (
              <button
                key={node.lessonId}
                type="button"
                className={`trail-node kid-card${node.lessonId === model.nextLessonId ? " is-next" : ""}`}
                disabled={!node.unlocked}
                data-lesson={node.lessonId}
                data-unlocked={node.unlocked ? "1" : "0"}
                data-earned={node.earned ? "1" : "0"}
                aria-label={node.unlocked ? node.title : `${node.title}. ${COPY.trail.locked}`}
                onClick={() => onPlay(node.lessonId)}
              >
                <Badge kind={node.badge} earned={node.earned} />
                <Stars value={node.stars} />
                <span className="trail-name">{node.title}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Gallery({ model }: { model: TrailModel }) {
  return (
    <ul className="gallery">
      {model.nodes.map((node) => (
        <li key={node.lessonId} data-lesson={node.lessonId} data-earned={node.earned ? "1" : "0"} data-unlocked={node.unlocked ? "1" : "0"}>
          <Badge kind={node.badge} earned={node.earned} />
          <Stars value={node.stars} />
          <span>{node.title}</span>
          {node.earned ? <em>{COPY.trail.earned}</em> : null}
        </li>
      ))}
    </ul>
  );
}

function Album({ model }: { model: TrailModel }) {
  const any = model.stickers.some((sticker) => sticker.owned);
  return (
    <div className="album-wrap">
      {any ? null : <p>{COPY.trail.emptyAlbum}</p>}
      <ul className="album">
        {model.stickers.map((sticker) => (
          <li key={sticker.id} className={sticker.owned ? "is-owned" : ""} data-sticker={sticker.id} data-owned={sticker.owned ? "1" : "0"}>
            <span className="album-seal" aria-hidden="true" />
            <span>{sticker.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
