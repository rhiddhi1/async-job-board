import pino from "pino";
import { env } from "../config/env";

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: ["req.headers.authorization", "password", "password_hash", "refreshToken"],
  base: { service: "async-job-board-api", environment: env.NODE_ENV },
});
