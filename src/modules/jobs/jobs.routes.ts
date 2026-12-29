import { Router } from "express";
import type { Pool } from "pg";
import type Redis from "ioredis";
import { authenticate, requireRole } from "../../http/middleware";
import { JobsService } from "./jobs.service";
import { jobsController } from "./jobs.controller";

export function jobsRoutes(pool: Pool, redis: Redis, jwtSecret: string): Router {
  const router = Router();
  const service = new JobsService(pool, redis);
  const controller = jobsController(service);
  router.get("/", controller.list);
  router.get("/mine", authenticate(jwtSecret), requireRole("recruiter", "admin"), controller.mine);
  router.get("/:jobId", controller.get);
  router.post("/", authenticate(jwtSecret), requireRole("recruiter", "admin"), controller.create);
  router.patch("/:jobId", authenticate(jwtSecret), requireRole("recruiter", "admin"), controller.update);
  return router;
}
