import type { ReactNode } from "react";
import "./key-chip.css";

export function KeyChip({ children }: { children: ReactNode }) {
  return <kbd className="dh-key">{children}</kbd>;
}
