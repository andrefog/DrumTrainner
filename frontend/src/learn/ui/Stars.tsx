import { COPY } from "../copy";

export function Stars({ value, animate = false }: { value: number; animate?: boolean }) {
  const stars = value >= 3 ? 3 : value >= 2 ? 2 : value >= 1 ? 1 : 0;
  return (
    <span className={`star-row${animate ? " is-animated" : ""}`} aria-label={COPY.debug.stars(stars)}>
      {[1, 2, 3].map((n) => (
        <svg key={n} className={n <= stars ? "is-on" : ""} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.6 14.7 8l6 .9-4.4 4.2 1 6.1L12 16.4 6.7 19.2l1-6.1L3.3 8.9 9.3 8z" />
        </svg>
      ))}
    </span>
  );
}
