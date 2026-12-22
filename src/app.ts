import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import express, { type Express } from "express";
import pinoHttp from "pino-http";
import type { Pool } from "pg";
import type Redis from "ioredis";
import type { Logger } from "pino";
import { authRoutes } from "./modules/auth/auth.routes";
import { jobsRoutes } from "./modules/jobs/jobs.routes";
import { applicationsRoutes } from "./modules/applications/applications.routes";
import type { ResumeStorage } from "./infrastructure/storage";
import { errorHandler } from "./http/middleware";
import { HttpError } from "./shared/errors";

export interface AppDependencies {
  pool: Pool;
  redis: Redis;
  logger: Logger;
  storage: ResumeStorage;
  jwtSecret: string;
  accessTokenTtl: string;
  refreshTokenTtlDays: number;
  uploadTmpDir: string;
}

export async function createApp(deps: AppDependencies): Promise<Express> {
  await mkdir(deps.uploadTmpDir, { recursive: true });
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(pinoHttp({
    logger: deps.logger,
    genReqId(request, response) {
      const incoming = request.headers["x-request-id"];
      const requestId = typeof incoming === "string" && /^[a-zA-Z0-9._:-]{1,128}$/.test(incoming) ? incoming : randomUUID();
      response.setHeader("x-request-id", requestId);
      return requestId;
    },
    customLogLevel(_request, response, error) {
      if (error || response.statusCode >= 500) return "error";
      if (response.statusCode >= 400) return "warn";
      return "info";
    },
  }));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));

  app.get("/", (_request, response) => response.json({
    service: "Async Job Board API",
    status: "ok",
    api: "/api/v1",
    documentation: "/openapi.yaml",
    health: { live: "/health/live", ready: "/health/ready" },
  }));

  app.get("/health/live", (_request, response) => response.json({ status: "ok" }));
  app.get("/health/ready", async (_request, response) => {
    const checks = await Promise.allSettled([deps.pool.query("SELECT 1"), deps.redis.ping()]);
    const status = checks.every((check) => check.status === "fulfilled") ? "ok" : "unavailable";
    response.status(status === "ok" ? 200 : 503).json({
      status,
      dependencies: { postgres: checks[0]?.status === "fulfilled" ? "ok" : "unavailable", redis: checks[1]?.status === "fulfilled" ? "ok" : "unavailable" },
    });
  });

  app.get("/openapi.yaml", (_request, response) => response.sendFile(path.resolve(process.cwd(), "docs/openapi.yaml")));
  app.use("/api/v1/auth", authRoutes(deps.pool, deps.redis, { secret: deps.jwtSecret, accessTtl: deps.accessTokenTtl, refreshDays: deps.refreshTokenTtlDays }));
  app.use("/api/v1/jobs", jobsRoutes(deps.pool, deps.redis, deps.jwtSecret));
  app.use("/api/v1/applications", applicationsRoutes(deps.pool, deps.redis, deps.storage, deps.jwtSecret, deps.uploadTmpDir));

  app.use((_request, _response, next) => next(new HttpError(404, "Route not found", "not_found")));
  app.use(errorHandler(deps.logger));
  return app;
}
