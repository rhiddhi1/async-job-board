import { createReadStream } from "node:fs";
import { open, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { Pool } from "pg";
import type { AuthUser } from "../../shared/auth";
import type { ResumeStorage } from "../../infrastructure/storage";
import { HttpError } from "../../shared/errors";
import { hasPdfMagicBytes } from "./applications.schema";
import { changeApplicationStatus, findResumeForViewer, listJobApplications, listMyApplications, submitApplication } from "./applications.repository";

export class ApplicationsService {
  constructor(private readonly pool: Pool, private readonly storage: ResumeStorage) {}

  async submit(applicantId: string, jobId: string, file: Express.Multer.File) {
    let key: string | undefined;
    try {
      const handle = await open(file.path, "r");
      const signature = Buffer.alloc(5);
      try { await handle.read(signature, 0, 5, 0); } finally { await handle.close(); }
      if (!hasPdfMagicBytes(signature)) throw new HttpError(400, "File contents are not a valid PDF", "invalid_upload");
      key = `resumes/${applicantId}/${randomUUID()}.pdf`;
      await this.storage.put(key, createReadStream(file.path), file.size);
      return await submitApplication(this.pool, applicantId, jobId, {
        key,
        filename: path.basename(file.originalname),
        sizeBytes: file.size,
      });
    } catch (error) {
      if (key) await this.storage.delete(key).catch(() => undefined);
      throw error;
    } finally {
      await unlink(file.path).catch(() => undefined);
    }
  }

  listMine(applicantId: string) { return listMyApplications(this.pool, applicantId); }
  listForJob(recruiter: AuthUser, jobId: string) { return listJobApplications(this.pool, recruiter, jobId); }
  updateStatus(recruiter: AuthUser, applicationId: string, status: string) {
    return changeApplicationStatus(this.pool, recruiter, applicationId, status);
  }

  async resume(viewer: AuthUser, applicationId: string) {
    const record = await findResumeForViewer(this.pool, viewer, applicationId);
    return { stream: await this.storage.get(record.key), filename: record.filename };
  }
}
