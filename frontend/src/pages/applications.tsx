import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, FileText, MapPin } from "lucide-react";
import { api } from "../api/client";
import type { Application } from "../api/types";
import { EmptyState, ErrorState, formatDate, Loading, StatusBadge } from "../components/ui";

export function ApplicationsPage() {
  const applications = useQuery({
    queryKey: ["applications", "mine"],
    queryFn: () => api<{ items: Application[] }>("/applications/mine"),
  });
  return <div className="page-stack">
    <div className="page-heading"><div className="section-kicker">APPLICANT WORKSPACE</div><h1>My applications</h1>
      <p>Follow the progress of the roles you have applied for.</p></div>
    {applications.isPending ? <Loading /> : applications.isError ? <ErrorState error={applications.error} retry={() => void applications.refetch()} />
      : applications.data.items.length === 0 ? <EmptyState title="No applications yet"><p>Explore open roles to submit your first application.</p>
        <Link className="button primary" to="/">Explore jobs <ArrowRight size={16} /></Link></EmptyState>
      : <div className="list-stack">{applications.data.items.map((item) => <article className="panel list-row" key={item.id}>
        <span className="row-icon"><FileText size={21} /></span>
        <div className="row-main"><h3>{item.job_title}</h3><p>{item.company_name} · Applied {formatDate(item.created_at)}</p>
          <small>{item.resume_filename}</small></div>
        <StatusBadge status={item.status} />
        {item.job_status === "open" ? <Link className="button secondary small" to={"/jobs/" + item.job_id}>View role <ArrowRight size={15} /></Link>
          : <span className="muted">Role unavailable</span>}
      </article>)}</div>}
  </div>;
}
