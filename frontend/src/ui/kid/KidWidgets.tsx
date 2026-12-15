import type { ButtonHTMLAttributes, ReactNode } from "react";

type Tone = "red" | "orange" | "green" | "blue" | "purple";

/** Chunky round action. The infantil theme paints the tone; other themes keep the plain round button. */
export function KidRoundButton({
  tone,
  className,
  children,
  ...rest
}: { tone: Tone; className?: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" data-tone={tone} className={`round-btn kid-round${className ? ` ${className}` : ""}`} {...rest}>
      {children}
    </button>
  );
}

export function KidCard({
  icon,
  title,
  meta,
  badge,
  className,
  children,
  ...rest
}: {
  icon?: ReactNode;
  title: string;
  meta?: ReactNode;
  badge?: ReactNode;
  className?: string;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`kid-card${className ? ` ${className}` : ""}`} {...rest}>
      {badge ? <span className="kid-card-badge">{badge}</span> : null}
      {icon ? <span className="kid-card-art">{icon}</span> : null}
      <strong className="kid-card-title">{title}</strong>
      {meta ? <span className="kid-card-meta">{meta}</span> : null}
      {children}
    </button>
  );
}
