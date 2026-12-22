import { pipeline } from "node:stream/promises";
import { unlink } from "node:fs/promises";
import type { Request, Response } from "express";
import type { AuthRequest } from "../../shared/auth";
import { HttpError } from "../../shared/errors";
import { applicationIdSchema, createApplicationSchema, updateApplicationStatusSchema } from "./applications.schema";
import { ApplicationsService } from "./applications.service";

export function applicationsController(service: ApplicationsService) {
  return {
    submit: async (request: Request, response: Response) => {
      const user = (request as AuthRequest).user!;
      let jobId: string;
      try { ({ jobId } = createApplicationSchema.parse(request.body)); }
      catch (error) {
        if (request.file) await unlink(request.file.path).catch(() => undefined);
        throw error;
      }
      if (!request.file) throw new HttpError(400, "A PDF resume is required", "resume_required");
      response.status(201).json(await service.submit(user.id, jobId, request.file));
    },
    mine: async (request: Request, response: Response) => {
      response.json({ items: await service.listMine((request as AuthRequest).user!.id) });
    },
    forJob: async (request: Request, response: Response) => {
      const jobId = createApplicationSchema.shape.jobId.parse(String(request.params.jobId));
      response.json({ items: await service.listForJob((request as AuthRequest).user!, jobId) });
    },
    resume: async (request: Request, response: Response) => {
      const viewer = (request as AuthRequest).user!;
      const applicationId = applicationIdSchema.parse(String(request.params.applicationId));
      const resume = await service.resume(viewer, applicationId);
      const filename = resume.filename.replace(/[\\/\r\n\"]+/g, "_");
      response.type("application/pdf");
      response.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      try { await pipeline(resume.stream as NodeJS.ReadableStream, response); }
      catch (error) { response.destroy(error as Error); }
    },
    updateStatus: async (request: Request, response: Response) => {
      const { status } = updateApplicationStatusSchema.parse(request.body);
      const applicationId = applicationIdSchema.parse(String(request.params.applicationId));
      response.json(await service.updateStatus((request as AuthRequest).user!, applicationId, status));
    },
  };
}
