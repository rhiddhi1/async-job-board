import type { Pool } from "pg";
import { HttpError } from "../../shared/errors";
import type { AuthUser } from "../../shared/auth";

export interface ResumeInfo { key: string; filename: string; sizeBytes: number }

export async function submitApplication(pool: Pool, applicantId: string, jobId: string, resume?: ResumeInfo) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const job = await client.query<{ id: string }>("SELECT id FROM jobs WHERE id = $1 AND status = 'open' FOR SHARE", [jobId]);
    if (!job.rows[0]) throw new HttpError(404, "Open job not found", "job_not_found");
    const application = await client.query(
      `INSERT INTO applications (job_id, applicant_id, resume_key, resume_filename, resume_size_bytes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, job_id, applicant_id, resume_filename, status, created_at, updated_at`,
      [jobId, applicantId, resume?.key ?? null, resume?.filename ?? null, resume?.sizeBytes ?? null],
    );
    const row = application.rows[0];
    await client.query(
      "INSERT INTO outbox_events (event_type, aggregate_id, payload) VALUES ('application.submitted', $1, $2)",
      [row.id, JSON.stringify({ applicationId: row.id })],
    );
    await client.query("INSERT INTO audit_logs (actor_id, action, entity_type, entity_id) VALUES ($1, 'application.submitted', 'application', $2)", [applicantId, row.id]);
    await client.query("COMMIT");
    return row;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function listMyApplications(pool: Pool, applicantId: string) {
  const result = await pool.query(
    `SELECT a.id, a.job_id, j.title AS job_title, j.status AS job_status, c.name AS company_name, a.resume_filename, a.status, a.created_at, a.updated_at
     FROM applications a JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id
     WHERE a.applicant_id = $1 ORDER BY a.created_at DESC, a.id DESC`, [applicantId]);
  return result.rows;
}

export async function listJobApplications(pool: Pool, recruiter: AuthUser, jobId: string) {
  const result = await pool.query(
    `SELECT a.id, a.job_id, a.applicant_id, u.name AS applicant_name, u.email AS applicant_email,
            a.resume_filename, a.status, a.created_at, a.updated_at
     FROM applications a JOIN jobs j ON j.id = a.job_id JOIN company_members cm ON cm.company_id = j.company_id
     JOIN users u ON u.id = a.applicant_id
     WHERE j.id = $1 AND (cm.user_id = $2 OR $3 = 'admin') ORDER BY a.created_at DESC, a.id DESC`, [jobId, recruiter.id, recruiter.role]);
  return result.rows;
}

export async function findResumeForViewer(pool: Pool, viewer: AuthUser, applicationId: string): Promise<ResumeInfo> {
  const result = await pool.query<ResumeInfo>(
    `SELECT a.resume_key AS key, a.resume_filename AS filename, a.resume_size_bytes AS "sizeBytes"
     FROM applications a JOIN jobs j ON j.id = a.job_id
     LEFT JOIN company_members cm ON cm.company_id = j.company_id AND cm.user_id = $2
     WHERE a.id = $1 AND (a.applicant_id = $2 OR cm.user_id IS NOT NULL OR $3 = 'admin')`,
    [applicationId, viewer.id, viewer.role],
  );
  const resume = result.rows[0];
  if (!resume?.key || !resume.filename) throw new HttpError(404, "Resume not found or access denied", "resume_not_found");
  return resume;
}

export async function changeApplicationStatus(pool: Pool, recruiter: AuthUser, applicationId: string, status: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE applications a SET status = $3, updated_at = now()
       FROM jobs j LEFT JOIN company_members cm ON cm.company_id = j.company_id AND cm.user_id = $2
       WHERE a.id = $1 AND j.id = a.job_id AND (cm.user_id IS NOT NULL OR $4 = 'admin')
       RETURNING a.id, a.job_id, a.applicant_id, a.status, a.created_at, a.updated_at`, [applicationId, recruiter.id, status, recruiter.role]);
    const application = result.rows[0];
    if (!application) throw new HttpError(404, "Application not found or you do not manage its job", "application_not_found");
    await client.query("INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata) VALUES ($1, 'application.status_changed', 'application', $2, $3)", [recruiter.id, applicationId, JSON.stringify({ status })]);
    await client.query("COMMIT");
    return application;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
