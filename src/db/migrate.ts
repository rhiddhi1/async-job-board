import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pool } from "../infrastructure/database";
import { logger } from "../infrastructure/logger";

async function migrate(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [741209]);
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const applied = await client.query<{ name: string }>("SELECT name FROM schema_migrations");
    const appliedNames = new Set(applied.rows.map((row) => row.name));
    const files = (await readdir(join(process.cwd(), "migrations"))).filter((file) => file.endsWith(".sql")).sort();

    for (const file of files) {
      if (appliedNames.has(file)) continue;
      const sql = await readFile(join(process.cwd(), "migrations", file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
        await client.query("COMMIT");
        logger.info({ migration: file }, "Database migration applied");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    try { await client.query("SELECT pg_advisory_unlock($1)", [741209]); } catch { /* connection may already be gone */ }
    client.release();
    await pool.end();
  }
}

migrate().catch((error) => {
  logger.error({ err: error }, "Database migration failed");
  process.exitCode = 1;
});
