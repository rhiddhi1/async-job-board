import { randomUUID } from "node:crypto";
import multer from "multer";
import { Router } from "express";
import type { Pool } from "pg";
import type Redis from "ioredis";
import { authenticate, redisRateLimit, requireRole } from "../../http/middleware";
import type { ResumeStorage } from "../../infrastructure/storage";
import { HttpError } from "../../shared/errors";
import { ApplicationsService } from "./applications.service";
import { applicationsController } from "./applications.controller";

export function applicationsRoutes(pool: Pool, redis: Redis, storage: ResumeStorage, jwtSecret: string, uploadTmpDir: string): Router {
  const router = Router();
  const controller = applicationsController(new ApplicationsService(pool, storage));
  const upload = multer({
    storage: multer.diskStorage({ destination: uploadTmpDir, filename: (_request, _file, callback) => callback(null, `${randomUUID()}.upload`) }),
    limits: { fileSize: 3 * 1024 * 1024, files: 1 },
    fileFilter: (_request, file, callback) => {
      if (file.mimetype !== "application/pdf") return callback(new HttpError(400, "Resume must be a PDF", "invalid_upload"));
      return callback(null, true);
    },
  });

  router.post("/", authenticate(jwtSecret), requireRole("applicant"), redisRateLimit(redis, "rate:apply", 5, 60), upload.single("resume"), controller.submit);
  router.get("/mine", authenticate(jwtSecret), requireRole("applicant"), controller.mine);
  router.get("/job/:jobId", authenticate(jwtSecret), requireRole("recruiter", "admin"), controller.forJob);
  router.get("/:applicationId/resume", authenticate(jwtSecret), controller.resume);
  router.patch("/:applicationId", authenticate(jwtSecret), requireRole("recruiter", "admin"), controller.updateStatus);
  return router;
}
