import type { ExerciseCategory } from "../../train/library";

export function CategoryArt({ id }: { id: ExerciseCategory }) {
  if (id === "fills") return <Spin />;
  if (id === "rudiments") return <Hands />;
  if (id === "feet") return <Feet />;
  if (id === "songs") return <Songs />;
  return <Groove />;
}

function Groove() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="34" r="18" fill="#c62828" />
      <circle cx="32" cy="34" r="8" fill="#ffe14a" />
      <rect x="30" y="8" width="4" height="16" rx="2" fill="#10243f" />
      <circle cx="18" cy="18" r="6" fill="#1565c0" />
      <circle cx="46" cy="16" r="7" fill="#2e7d32" />
    </svg>
  );
}

function Spin() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M10 46 L28 18" stroke="#f6e7c1" strokeWidth="4" strokeLinecap="round" />
      <path d="M54 46 L36 18" stroke="#f6e7c1" strokeWidth="4" strokeLinecap="round" />
      <circle cx="26" cy="16" r="5" fill="#ffe14a" />
      <circle cx="38" cy="16" r="5" fill="#ff5a5a" />
      <ellipse cx="32" cy="48" rx="16" ry="6" fill="#1565c0" />
    </svg>
  );
}

function Hands() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M16 40 Q16 18 28 18 Q36 18 36 30 V44" fill="#ffe14a" stroke="#10243f" strokeWidth="2" />
      <path d="M48 40 Q48 18 36 18" fill="none" stroke="#ff5a5a" strokeWidth="8" strokeLinecap="round" />
      <circle cx="22" cy="46" r="6" fill="#2e7d32" />
      <circle cx="42" cy="46" r="6" fill="#1565c0" />
    </svg>
  );
}

function Songs() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="38" r="16" fill="#db2777" />
      <circle cx="32" cy="38" r="6" fill="#ffe14a" />
      <path d="M22 14 V30" stroke="#10243f" strokeWidth="3" strokeLinecap="round" />
      <path d="M42 10 V26" stroke="#10243f" strokeWidth="3" strokeLinecap="round" />
      <path d="M22 14 H42" stroke="#10243f" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="18" cy="31" rx="6" ry="4" fill="#ffe14a" />
      <ellipse cx="46" cy="27" rx="6" ry="4" fill="#38bdf8" />
    </svg>
  );
}

function Feet() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="22" cy="40" rx="12" ry="8" fill="#1565c0" />
      <ellipse cx="44" cy="42" rx="12" ry="8" fill="#2e7d32" />
      <circle cx="16" cy="30" r="4" fill="#ffe14a" />
      <circle cx="24" cy="26" r="3" fill="#ffe14a" />
      <circle cx="50" cy="30" r="4" fill="#ff5a5a" />
      <circle cx="42" cy="26" r="3" fill="#ff5a5a" />
    </svg>
  );
}
