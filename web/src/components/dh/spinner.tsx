import "./spinner.css";

export function Spinner({ label = "Loading" }: { label?: string }) {
  return <span className="dh-spinner" role="status" aria-label={label} />;
}
