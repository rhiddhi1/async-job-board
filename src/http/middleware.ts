import type { ErrorRequestHandler, RequestHandler } from "express";
import { z, ZodError } from "zod";
import type Redis from "ioredis";
import type { Logger } from "pino";
import { verifyAccessToken, type AuthRequest, type UserRole } from "../shared/auth";
import { HttpError, isPostgresUniqueViolation } from "../shared/errors";

export function authenticate(secret: string): RequestHandler {
  return (request, _response, next) => {
    const header = request.header("authorization");
    if (!header?.startsWith("Bearer ")) return next(new HttpError(401, "Bearer token required", "unauthorized"));
    try {
      (request as AuthRequest).user = verifyAccessToken(header.slice(7), secret);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (request, _response, next) => {
    const user = (request as AuthRequest).user;
    if (!user) return next(new HttpError(401, "Authentication required", "unauthorized"));
    if (!roles.includes(user.role)) return next(new HttpError(403, "Insufficient role", "forbidden"));
    next();
  };
}

export function redisRateLimit(redis: Redis, keyPrefix: string, max: number, windowSeconds: number): RequestHandler {
  return async (request, response, next) => {
    try {
      const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
      const key = `${keyPrefix}:${request.ip}:${bucket}`;
      const count = Number(await redis.eval(
        "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return count",
        1, key, windowSeconds,
      ));
      response.setHeader("RateLimit-Limit", String(max));
      response.setHeader("RateLimit-Remaining", String(Math.max(0, max - count)));
      if (count > max) {
        response.setHeader("Retry-After", String(windowSeconds - (Math.floor(Date.now() / 1000) % windowSeconds)));
        return response.status(429).json({ error: { code: "rate_limited", message: "Too many requests" } });
      }
      next();
    } catch {
      // Rate limiting must not turn a Redis outage into an API outage.
      next();
    }
  };
}

export const errorHandler = (logger: Logger): ErrorRequestHandler => (error: unknown, request, response, _next) => {
  if (error instanceof ZodError) {
    return response.status(400).json({ error: { code: "validation_error", message: "Request validation failed", issues: z.treeifyError(error) } });
  }
  if (isPostgresUniqueViolation(error)) {
    return response.status(409).json({ error: { code: "conflict", message: "A record with these values already exists" } });
  }
  if (error instanceof HttpError) {
    return response.status(error.status).json({ error: { code: error.code, message: error.message } });
  }
  if (error && typeof error === "object" && "type" in error && error.type === "entity.parse.failed") {
    return response.status(400).json({ error: { code: "invalid_json", message: "Request body must be valid JSON" } });
  }
  if (error && typeof error === "object" && "name" in error && error.name === "MulterError") {
    const code = "code" in error ? error.code : undefined;
    const message = code === "LIMIT_FILE_SIZE" ? "Resume must be 3 MB or smaller" : "Invalid file upload";
    return response.status(400).json({ error: { code: "invalid_upload", message } });
  }
  logger.error({ err: error, requestId: request.id }, "Unhandled request error");
  return response.status(500).json({ error: { code: "internal_error", message: "Internal server error" } });
};
