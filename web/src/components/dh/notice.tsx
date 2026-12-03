import type { ReactNode } from "react";
import "./notice.css";

export function Notice({ kind, title, children }: { kind?: "good" | "warn" | "bad"; title?: string; children?: ReactNode }) {
  return (
    <p className="dh-notice" data-kind={kind} role={kind === "bad" ? "alert" : "status"}>
      <span>
        {title && <b>{title} </b>}
        {children}
      </span>
    </p>
  );
}
