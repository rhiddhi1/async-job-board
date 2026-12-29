import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, Download, Pencil, Plus, Users } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, downloadResume } from "../api/client";
import type { Application, ApplicationStatus, Job, JobInput } from "../api/types";
import { CompanyIcon, EmptyState, ErrorState, formatDate, Loading, StatusBadge } from "../components/ui";
import { FieldError } from "./auth";

const managedKey = ["jobs", "mine"];
function useManagedJobs() {
  return useQuery({ queryKey: managedKey, queryFn: () => api<{ items: Job[] }>("/jobs/mine") });
}
const jobSchema = z.object({
  title: z.string().trim().min(3, "Use at least 3 characters").max(160),
  location: z.string().trim().min(2, "Enter a location").max(160),
  description: z.string().trim().min(20, "Add at least 20 characters").max(20000),
  status: z.enum(["draft", "open", "closed"]),
});

function JobEditor({ job, onClose }: { job?: Job; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const client = useQueryClient();
  const [error, setError] = useState("");
  const form = useForm<JobInput>({
    resolver: zodResolver(jobSchema),
    defaultValues: job ? { title: job.title, location: job.location, description: job.description, status: job.status }
      : { title: "", location: "", description: "", status: "open" },
  });
  useEffect(() => { dialog.current?.showModal(); }, []);
  const submit = form.handleSubmit(async (data) => {
    setError("");
    try {
      if (job) await api<Job>("/jobs/" + job.id, { method: "PATCH", body: JSON.stringify(data) });
      else {
        if (data.status === "closed") { setError("New jobs must be open or draft."); return; }
        await api<Job>("/jobs", { method: "POST", body: JSON.stringify(data) });
      }
      await client.invalidateQueries({ queryKey: ["jobs"] });
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save job."); }
  });
  return <dialog ref={dialog} className="editor-dialog" onCancel={onClose}>
    <div className="dialog-heading"><div><div className="section-kicker">RECRUITER WORKSPACE</div><h2>{job ? "Edit job" : "Create a job"}</h2></div>
      <button className="button secondary small" onClick={onClose}>Close</button></div>
    <form className="form-stack" onSubmit={submit}>
      <label className="form-field">Job title<input {...form.register("title")} placeholder="e.g. Backend Developer" /><FieldError message={form.formState.errors.title?.message} /></label>
      <label className="form-field">Location<input {...form.register("location")} placeholder="e.g. Kathmandu" /><FieldError message={form.formState.errors.location?.message} /></label>
      <label className="form-field">Description<textarea rows={7} {...form.register("description")} placeholder="Describe the role and requirements" /><FieldError message={form.formState.errors.description?.message} /></label>
      <label className="form-field">Status<select {...form.register("status")}><option value="open">Open</option><option value="draft">Draft</option>
        {job && <option value="closed">Closed</option>}</select></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button primary" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Saving..." : job ? "Save changes" : "Create job"}</button>
    </form>
  </dialog>;
}

export function WorkspacePage() {
  const jobs = useManagedJobs();
  const [editing, setEditing] = useState<Job | "new" | null>(null);
  return <div className="page-stack">
    <div className="page-heading heading-action"><div><div className="section-kicker">RECRUITER WORKSPACE</div><h1>Manage jobs</h1>
      <p>Publish roles and review the applications for your company.</p></div>
      <button className="button primary" onClick={() => setEditing("new")}><Plus size={18} />Create job</button></div>
    {jobs.isPending ? <Loading /> : jobs.isError ? <ErrorState error={jobs.error} retry={() => void jobs.refetch()} />
      : jobs.data.items.length === 0 ? <EmptyState title="No jobs yet"><p>Create a job to start receiving applications.</p>
        <button className="button primary" onClick={() => setEditing("new")}><Plus size={16} />Create job</button></EmptyState>
      : <div className="list-stack">{jobs.data.items.map((job) => <article className="panel list-row" key={job.id}>
        <CompanyIcon name={job.company_name} large /><div className="row-main"><h3>{job.title}</h3>
          <p>{job.company_name} · {job.location}</p><small>Updated {formatDate(job.updated_at)}</small></div>
        <StatusBadge status={job.status} />
        <button className="button secondary small" onClick={() => setEditing(job)}><Pencil size={15} />Edit</button>
        <Link className="button secondary small" to={"/workspace/jobs/" + job.id}>Applicants <ArrowRight size={15} /></Link>
      </article>)}</div>}
    {editing && <JobEditor job={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
  </div>;
}

export function JobApplicantsPage() {
  const { id = "" } = useParams();
  const jobs = useManagedJobs();
  const client = useQueryClient();
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const job = jobs.data?.items.find((item) => item.id === id);
  const applicants = useQuery({
    queryKey: ["applications", "job", id],
    queryFn: () => api<{ items: Application[] }>("/applications/job/" + encodeURIComponent(id)),
    enabled: Boolean(job),
  });
  const update = useMutation({
    mutationFn: ({ applicationId, status }: { applicationId: string; status: Exclude<ApplicationStatus, "submitted"> }) =>
      api("/applications/" + applicationId, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["applications", "job", id] }),
    onError: (e) => setError(e instanceof Error ? e.message : "Could not update status."),
  });
  async function download(item: Application) {
    setError("");
    try {
      const blob = await downloadResume(item.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = item.resume_filename ?? "resume.pdf"; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not download resume."); }
  }
  if (jobs.isPending) return <Loading />;
  if (jobs.isError) return <ErrorState error={jobs.error} retry={() => void jobs.refetch()} />;
  if (!job) return <EmptyState title="Job not found"><Link className="button secondary" to="/workspace">Back to workspace</Link></EmptyState>;
  return <div className="page-stack">
    <Link className="back-link" to="/workspace"><ArrowLeft size={16} />Recruiter workspace</Link>
    <div className="page-heading heading-action"><div><div className="section-kicker"><BriefcaseBusiness size={15} /> JOB WORKSPACE</div>
      <h1>{job.title}</h1><p>{job.company_name} · {job.location}</p></div>
      <button className="button secondary" onClick={() => setEditing(true)}><Pencil size={16} />Edit job</button></div>
    <section><div className="section-heading"><div><h2>Applicants</h2><p>Review resumes and update application status.</p></div><StatusBadge status={job.status} /></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {applicants.isPending ? <Loading /> : applicants.isError ? <ErrorState error={applicants.error} retry={() => void applicants.refetch()} />
        : applicants.data.items.length === 0 ? <EmptyState title="No applicants yet"><p>Applications for this role will appear here.</p></EmptyState>
        : <div className="list-stack">{applicants.data.items.map((item) => <article className="panel list-row" key={item.id}>
          <span className="row-icon"><Users size={21} /></span><div className="row-main"><h3>{item.applicant_name}</h3>
            <p>{item.applicant_email} · {formatDate(item.created_at)}</p></div>
          <StatusBadge status={item.status} />
          <button className="button secondary small" onClick={() => void download(item)}><Download size={15} />Resume</button>
          <select aria-label={"Update status for " + item.applicant_name} className="status-select" value={item.status} disabled={update.isPending}
            onChange={(e) => { setError(""); update.mutate({ applicationId: item.id, status: e.target.value as Exclude<ApplicationStatus, "submitted"> }); }}>
            {item.status === "submitted" && <option value="submitted" disabled>Submitted</option>}
            <option value="reviewing">Reviewing</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option>
          </select>
        </article>)}</div>}
    </section>
    {editing && <JobEditor job={job} onClose={() => setEditing(false)} />}
  </div>;
}
