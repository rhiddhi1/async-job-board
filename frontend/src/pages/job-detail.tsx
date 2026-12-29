import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, FileText, MapPin, Upload } from "lucide-react";
import { api } from "../api/client";
import type { Application, Job } from "../api/types";
import { CompanyIcon, ErrorState, formatDate, Loading, StatusBadge } from "../components/ui";
import { useAuth } from "../features/auth";

export function JobDetailPage() {
  const { id = "" } = useParams();
  const { user, ready } = useAuth();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const job = useQuery({ queryKey: ["job", id], queryFn: () => api<Job>("/jobs/" + encodeURIComponent(id)), enabled: Boolean(id) });
  const mine = useQuery({ queryKey: ["applications", "mine"], queryFn: () => api<{ items: Application[] }>("/applications/mine"), enabled: user?.role === "applicant" });
  const existing = mine.data?.items.find((item) => item.job_id === id);
  async function apply(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!file || file.size > 3 * 1024 * 1024 || !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Choose a PDF resume up to 3 MB."); return;
    }
    const data = new FormData();
    data.set("jobId", id); data.set("resume", file);
    setBusy(true);
    try {
      await api("/applications", { method: "POST", body: data });
      setSubmitted(true);
      await queryClient.invalidateQueries({ queryKey: ["applications", "mine"] });
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to submit application."); }
    finally { setBusy(false); }
  }
  if (job.isPending) return <Loading label="Loading job details..." />;
  if (job.isError) return <ErrorState error={job.error} retry={() => void job.refetch()} />;
  const role = job.data;
  if (!role) return null;
  return <div className="page-stack">
    <Link className="back-link" to="/"><ArrowLeft size={16} />Explore jobs</Link>
    <section className="detail-header panel">
      <CompanyIcon name={role.company_name} large />
      <div><div className="muted">{role.company_name}</div><h1>{role.title}</h1>
        <div className="detail-meta"><span><MapPin size={16} />{role.location}</span><span>Posted {formatDate(role.created_at)}</span><StatusBadge status={role.status} /></div>
      </div>
    </section>
    <div className="detail-grid">
      <section className="panel prose-panel"><div className="section-kicker">THE ROLE</div><h2>Job description</h2><p className="description-text">{role.description}</p></section>
      <section className="panel apply-panel"><div className="section-kicker">NEXT STEP</div><h2>Apply for this role</h2>
        {!ready ? <Loading /> : !user ? <><p className="muted">Sign in as an applicant to submit your resume.</p>
          <Link className="button primary" to="/sign-in" state={{ from: "/jobs/" + id }}>Sign in to apply</Link></>
          : user.role !== "applicant" ? <p className="muted">Applications are available to applicant accounts.</p>
          : submitted || existing ? <div className="success-note"><CheckCircle2 size={20} />Application submitted
            <Link to="/applications">View applications</Link></div>
          : mine.isPending ? <Loading /> : mine.isError ? <ErrorState error={mine.error} retry={() => void mine.refetch()} />
          : <form className="form-stack" onSubmit={apply}>
            <label className="upload-box"><Upload size={22} /><span>{file ? file.name : "Choose PDF resume"}</span>
              <small><FileText size={13} /> PDF, up to 3 MB</small>
              <input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button primary" disabled={busy}>{busy ? "Submitting..." : "Submit application"}</button>
          </form>}
      </section>
    </div>
  </div>;
}
