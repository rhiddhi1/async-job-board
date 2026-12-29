import type Redis from "ioredis";
import type { Pool } from "pg";
import type { AuthUser } from "../../shared/auth";
import { HttpError } from "../../shared/errors";
import { createJob, getJob, listManagedJobs, listOpenJobs, updateJob } from "./jobs.repository";
import { decodeJobCursor, encodeJobCursor } from "./jobs.schema";

export class JobsService {
  constructor(private readonly pool: Pool, private readonly redis: Redis) {}

  async list(input: { location?: string; search?: string; limit: number; cursor?: string }) {
    const cursor = input.cursor ? decodeJobCursor(input.cursor) : undefined;
    let cacheKey: string | undefined;
    try {
      const version = await this.redis.get("jobs:cache:version") ?? "0";
      cacheKey = `jobs:v${version}:${JSON.stringify({ location: input.location?.toLowerCase(), search: input.search?.toLowerCase(), limit: input.limit, cursor })}`;
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        try { return JSON.parse(cached) as { items: unknown[]; nextCursor: string | null }; }
        catch { await this.redis.del(cacheKey); }
      }
    } catch {
      // PostgreSQL remains available for reads when the optional cache is down.
      cacheKey = undefined;
    }

    const rows = await listOpenJobs(this.pool, { ...input, cursor });
    const hasMore = rows.length > input.limit;
    const page = rows.slice(0, input.limit);
    const result = {
      items: page,
      nextCursor: hasMore && page.length ? encodeJobCursor(page[page.length - 1]!.created_at, page[page.length - 1]!.id) : null,
    };
    if (cacheKey) await this.redis.set(cacheKey, JSON.stringify(result), "EX", 60).catch(() => undefined);
    return result;
  }

  async mine(user: AuthUser) {
    return { items: await listManagedJobs(this.pool, user) };
  }

  async get(id: string) {
    const job = await getJob(this.pool, id);
    if (!job) throw new HttpError(404, "Job not found", "job_not_found");
    return job;
  }

  async create(user: AuthUser, input: Parameters<typeof createJob>[2]) {
    const job = await createJob(this.pool, user, input);
    await this.redis.incr("jobs:cache:version").catch(() => undefined);
    return job;
  }

  async update(user: AuthUser, id: string, input: Record<string, unknown>) {
    const job = await updateJob(this.pool, user, id, input);
    await this.redis.incr("jobs:cache:version").catch(() => undefined);
    return job;
  }
}
