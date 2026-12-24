import { COPY } from "./copy";
import { createLearnKit } from "./kit";
import { seedStarterPlayers } from "./progress";
import type { KeyValueStorage } from "./storage";

const PANEL_ID = "aprender-debug";

/** Hidden unless the page is opened with `?aprender=1`. Does not touch the trainer UI. */
export function mountLearnDebug(doc: Document = document, storage?: KeyValueStorage): void {
  try {
    if (typeof doc === "undefined") return;
    const params = new URLSearchParams(doc.defaultView?.location.search ?? "");
    if (params.get("aprender") !== "1") return;
    if (doc.getElementById(PANEL_ID)) return;
    const kit = createLearnKit(storage ? { storage } : {});
    seedStarterPlayers(kit.progress);
    doc.body.append(panel(doc, kit));
  } catch {
    /* A debug panel must not break the trainer. */
  }
}

function panel(doc: Document, kit: ReturnType<typeof createLearnKit>): HTMLElement {
  const aside = doc.createElement("aside");
  aside.id = PANEL_ID;
  aside.style.cssText = [
    "position:fixed",
    "right:8px",
    "bottom:8px",
    "z-index:20",
    "width:220px",
    "max-height:40vh",
    "overflow:auto",
    "padding:8px 10px",
    "border-radius:8px",
    "background:#111827",
    "color:#f9fafb",
    "font:12px/1.4 system-ui,sans-serif",
  ].join(";");

  const title = doc.createElement("strong");
  title.textContent = COPY.debug.title;
  aside.append(title);

  const player = kit.progress.active();
  const who = doc.createElement("p");
  who.textContent = player?.name ?? "";
  aside.append(who);

  const streak = doc.createElement("p");
  streak.textContent = COPY.debug.streak(kit.progress.streak().streak);
  aside.append(streak);

  const open = kit.progress.lessonCards().filter((card) => card.unlocked);
  const count = doc.createElement("p");
  count.textContent = COPY.debug.openLessons(open.length);
  aside.append(count);

  for (const card of open) {
    const line = doc.createElement("p");
    line.textContent = `${card.lesson.title} — ${COPY.debug.stars(card.stars)}`;
    aside.append(line);
  }

  const close = doc.createElement("button");
  close.type = "button";
  close.textContent = COPY.debug.close;
  close.addEventListener("click", () => aside.remove());
  aside.append(close);
  return aside;
}
