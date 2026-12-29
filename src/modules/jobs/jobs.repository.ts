import type { Pool } from "pg";
import type { AuthUser } from "../../shared/auth";
import { HttpError } from "../../shared/errors";

export interface JobRecord {
  id: string; company_id: string; company_name: string; created_by: string;
  title: string; description: string; location: string; status: "draft" | "open" | "closed";
  created_at: Date; updated_at: Date;
}

export async function listOpenJobs(pool: Pool, input: { location?: string; search?: string; limit: number; cursor?: { createdAt: string; id: string } }): Promise<JobRecord[]> {
  const result = await pool.query<JobRecord>(
    `SELECT j.id, j.company_id, c.name AS company_name, j.created_by, j.title, j.description, j.location, j.status, j.created_at, j.updated_at
     FROM jobs j JOIN companies c ON c.id = j.company_id
     WHERE j.status = 'open'
       AND ($1::text IS NULL OR lower(j.location) = lower($1))
       AND ($2::timestamptz IS NULL OR (j.created_at, j.id) < ($2::timestamptz, $3::uuid))
       AND ($5::text IS NULL OR position(lower($5) in lower(j.title || ' ' || j.description || ' ' || j.location || ' ' || c.name)) > 0)
     ORDER BY j.created_at DESC, j.id DESC
     LIMIT $4`,
    [input.location ?? null, input.cursor?.createdAt ?? null, input.cursor?.id ?? null, input.limit + 1, input.search || null],
  );
  return result.rows;
}

export async function listManagedJobs(pool: Pool, user: AuthUser): Promise<JobRecord[]> {
  const result = await pool.query<JobRecord>(
    `SELECT j.id, j.company_id, c.name AS company_name, j.created_by, j.title, j.description, j.location, j.status, j.created_at, j.updated_at
     FROM jobs j JOIN companies c ON c.id = j.company_id
     WHERE $2 = 'admin' OR EXISTS (
       SELECT 1 FROM company_members cm WHERE cm.company_id = j.company_id AND cm.user_id = $1
     ) ORDER BY j.created_at DESC, j.id DESC`,
    [user.id, user.role],
  );
  return result.rows;
}

export async function getJob(pool: Pool, id: string): Promise<JobRecord | undefined> {
  const result = await pool.query<JobRecord>(
    `SELECT j.id, j.company_id, c.name AS company_name, j.created_by, j.title, j.description, j.location, j.status, j.created_at, j.updated_at
     FROM jobs j JOIN companies c ON c.id = j.company_id WHERE j.id = $1 AND j.status = 'open'`, [id]);
  return result.rows[0];
}

export async function createJob(pool: Pool, user: AuthUser, input: { companyId?: string; title: string; description: string; location: string; status: "draft" | "open" }): Promise<JobRecord> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<Omit<JobRecord, "company_name">>(
      `INSERT INTO jobs (company_id, created_by, title, description, location, status)
       SELECT c.id, $1, $4, $5, $6, $7 FROM companies c
       WHERE c.id = COALESCE(
         CASE WHEN $2 = 'admin' THEN $3::uuid END,
         (SELECT cm.company_id FROM company_members cm WHERE cm.user_id = $1 AND ($3::uuid IS NULL OR cm.company_id = $3)
          ORDER BY (cm.role = 'owner') DESC LIMIT 1)
       )
       RETURNING id, company_id, created_by, title, description, location, status, created_at, updated_at`,
      [user.id, user.role, input.companyId ?? null, input.title, input.description, input.location, input.status],
    );
    const inserted = result.rows[0];
    if (!inserted) throw new HttpError(403, "A valid company membership is required to post a job", "company_required");
    const company = await client.query<{ name: string }>("SELECT name FROM companies WHERE id = $1", [inserted.company_id]);
    const job: JobRecord = { ...inserted, company_name: company.rows[0]!.name };
    await client.query("INSERT INTO audit_logs (actor_id, action, entity_type, entity_id) VALUES ($1, 'job.created', 'job', $2)", [user.id, job.id]);
    await client.query("COMMIT");
    return job;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateJob(pool: Pool, user: AuthUser, id: string, input: Record<string, unknown>): Promise<JobRecord> {
  const fields = ["title", "description", "location", "status"] as const;
  const assignments: string[] = [];
  const values: unknown[] = [id, user.id];
  for (const field of fields) {
    if (input[field] !== undefined) {
      values.push(input[field]);
      assignments.push(`${field} = $${values.length}`);
    }
  }
  const roleParameter = values.length + 1;
  values.push(user.role);
  assignments.push("updated_at = now()");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<JobRecord>(
      `UPDATE jobs j SET ${assignments.join(", ")}
       FROM companies c LEFT JOIN company_members cm ON cm.company_id = c.id AND cm.user_id = $2
       WHERE j.id = $1 AND c.id = j.company_id AND (cm.user_id IS NOT NULL OR $${roleParameter} = 'admin')
       RETURNING j.id, j.company_id, c.name AS company_name, j.created_by, j.title, j.description, j.location, j.status, j.created_at, j.updated_at`,
      values,
    );
    const job = result.rows[0];
    if (!job) throw new HttpError(404, "Job not found or you do not manage its company", "job_not_found");
    await client.query("INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata) VALUES ($1, 'job.updated', 'job', $2, $3)", [user.id, id, JSON.stringify(input)]);
    await client.query("COMMIT");
    return job;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
