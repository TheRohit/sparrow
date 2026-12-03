import type { ReactNode } from "react";
import "./badge.css";

export function Badge({ tone, children }: { tone?: "green" | "blue"; children: ReactNode }) {
  const className = tone ? "dh-badge dh-badge--" + tone : "dh-badge";
  return <span className={className}>{children}</span>;
}
