import { AlertCircle, BriefcaseBusiness, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

const colors = ["sage", "lavender", "peach", "sky", "sand", "rose"];
export function CompanyIcon({ name, large = false }: { name: string; large?: boolean }) {
  const hash = Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  return <span className={"company-icon " + colors[hash % colors.length] + (large ? " large" : "")} aria-hidden="true">{initials || <BriefcaseBusiness size={20} />}</span>;
}
export function StatusBadge({ status }: { status: string }) {
  return <span className={"status-badge status-" + status}><span />{status}</span>;
}
export function Loading({ label = "Loading..." }: { label?: string }) {
  return <div className="state-box" role="status"><LoaderCircle className="spin" size={22} /><span>{label}</span></div>;
}
export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div className="state-box error-state" role="alert"><AlertCircle size={22} />
    <span>{error instanceof Error ? error.message : "Something went wrong."}</span>
    {retry && <button className="button secondary small" onClick={retry}>Try again</button>}
  </div>;
}
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="state-box empty-state"><BriefcaseBusiness size={25} /><strong>{title}</strong>{children}</div>;
}
export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}
export function relativeDate(value: string) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000));
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return days + " days ago";
  return formatDate(value);
}
