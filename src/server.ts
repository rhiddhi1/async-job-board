import { createApp } from "./app";
import { env } from "./config/env";
import { pool } from "./infrastructure/database";
import { logger } from "./infrastructure/logger";
import { redis } from "./infrastructure/redis";
import { ensureResumeBucket, resumeStorage } from "./infrastructure/storage";

async function start(): Promise<void> {
  await Promise.all([pool.query("SELECT 1"), redis.connect()]);
  await ensureResumeBucket();
  const app = await createApp({
    pool, redis, logger, storage: resumeStorage,
    jwtSecret: env.JWT_ACCESS_SECRET,
    accessTokenTtl: env.ACCESS_TOKEN_TTL,
    refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
    uploadTmpDir: env.UPLOAD_TMP_DIR,
  });
  const server = app.listen(env.PORT, () => logger.info({ port: env.PORT }, "HTTP server listening"));

  const shutdown = (signal: string) => {
    logger.info({ signal }, "Shutting down HTTP server");
    server.close(() => {
      void Promise.all([pool.end(), redis.quit()]).finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

start().catch((error) => {
  logger.fatal({ err: error }, "API startup failed");
  process.exit(1);
});
