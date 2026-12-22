import type { Request, Response } from "express";
import type { AuthRequest } from "../../shared/auth";
import { createJobSchema, jobIdSchema, listJobsSchema, updateJobSchema } from "./jobs.schema";
import { JobsService } from "./jobs.service";

export function jobsController(service: JobsService) {
  return {
    list: async (request: Request, response: Response) => {
      response.json(await service.list(listJobsSchema.parse(request.query)));
    },
    get: async (request: Request, response: Response) => {
      response.json(await service.get(jobIdSchema.parse(String(request.params.jobId))));
    },
    create: async (request: Request, response: Response) => {
      response.status(201).json(await service.create((request as AuthRequest).user!, createJobSchema.parse(request.body)));
    },
    update: async (request: Request, response: Response) => {
      const input = updateJobSchema.parse(request.body);
      response.json(await service.update((request as AuthRequest).user!, jobIdSchema.parse(String(request.params.jobId)), input));
    },
  };
}
