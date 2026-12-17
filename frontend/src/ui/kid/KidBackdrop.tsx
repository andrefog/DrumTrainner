/** Solid frame behind the Infantil chrome. The cartoon sky lives only on the stage. */
export function KidBackdrop({ quiet }: { quiet: boolean }) {
  return <div className={`kid-backdrop${quiet ? " is-quiet" : ""}`} aria-hidden="true" />;
}
