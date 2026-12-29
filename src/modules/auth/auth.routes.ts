import { Router } from "express";
import type { Pool } from "pg";
import type Redis from "ioredis";
import { AuthService } from "./auth.service";
import { authController } from "./auth.controller";
import { redisRateLimit } from "../../http/middleware";

export function authRoutes(pool: Pool, redis: Redis, config: { secret: string; accessTtl: string; refreshDays: number }): Router {
  const router = Router();
  const service = new AuthService(pool, config);
  const controller = authController(service, config.refreshDays);
  const limiter = redisRateLimit(redis, "rate:auth", 10, 60);

  router.post("/register", limiter, controller.register);
  router.post("/login", limiter, controller.login);
  router.post("/refresh", limiter, controller.refresh);
  router.post("/logout", controller.logout);
  return router;
}
