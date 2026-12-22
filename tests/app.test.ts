import pino from "pino";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";

function testDependencies() {
  const pool = { query: vi.fn().mockResolvedValue({ rows: [{ ok: 1 }] }), connect: vi.fn() };
  const redis = {
    ping: vi.fn().mockResolvedValue("PONG"),
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue("OK"),
    incr: vi.fn().mockResolvedValue(1),
    expire: vi.fn().mockResolvedValue(1),
  };
  const storage = { put: vi.fn(), delete: vi.fn() };
  return { pool, redis, storage };
}

describe("HTTP foundation", () => {
  it("returns API and documentation links at the root", async () => {
    const app = await createApp({ ...testDependencies(), logger: pino({ enabled: false }), jwtSecret: "test-secret-with-at-least-32-characters", accessTokenTtl: "15m", refreshTokenTtlDays: 30, uploadTmpDir: "/tmp/job-board-tests" } as never);
    const response = await request(app).get("/");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ service: "Async Job Board API", api: "/api/v1", documentation: "/openapi.yaml" });
  });

  it("returns liveness and dependency readiness with a request id", async () => {
    const deps = testDependencies();
    const app = await createApp({ ...deps, logger: pino({ enabled: false }), jwtSecret: "test-secret-with-at-least-32-characters", accessTokenTtl: "15m", refreshTokenTtlDays: 30, uploadTmpDir: "/tmp/job-board-tests" } as never);
    const live = await request(app).get("/health/live").set("x-request-id", "test-request-123");
    expect(live.status).toBe(200);
    expect(live.headers["x-request-id"]).toBe("test-request-123");
    expect(live.body).toEqual({ status: "ok" });

    const ready = await request(app).get("/health/ready");
    expect(ready.status).toBe(200);
    expect(ready.body.dependencies).toEqual({ postgres: "ok", redis: "ok" });
  });

  it("rejects protected job writes without an access token", async () => {
    const app = await createApp({ ...testDependencies(), logger: pino({ enabled: false }), jwtSecret: "test-secret-with-at-least-32-characters", accessTokenTtl: "15m", refreshTokenTtlDays: 30, uploadTmpDir: "/tmp/job-board-tests" } as never);
    const response = await request(app).post("/api/v1/jobs").send({ title: "Backend Developer" });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("unauthorized");
  });

  it("reports unavailable dependencies from the readiness check", async () => {
    const deps = testDependencies();
    deps.redis.ping.mockRejectedValue(new Error("Redis unavailable"));
    const app = await createApp({ ...deps, logger: pino({ enabled: false }), jwtSecret: "test-secret-with-at-least-32-characters", accessTokenTtl: "15m", refreshTokenTtlDays: 30, uploadTmpDir: "/tmp/job-board-tests" } as never);
    const response = await request(app).get("/health/ready");
    expect(response.status).toBe(503);
    expect(response.body.dependencies.redis).toBe("unavailable");
  });
});
