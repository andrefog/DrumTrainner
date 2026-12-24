/** Small hat drawn over the mascot and the count-in sprite. It does not change the sheet. */
export function SantaHat({ className = "santa-hat" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 40" aria-hidden="true">
      <path d="M8 32 Q28 2 58 26" fill="#d32f2f" />
      <rect x="4" y="28" width="48" height="8" rx="4" fill="#fff" />
      <circle cx="54" cy="22" r="7" fill="#fff" />
    </svg>
  );
}
