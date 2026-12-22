import { Worker, Queue } from "bullmq";
import Redis from "ioredis";
import { env } from "./config/env";
import { pool } from "./infrastructure/database";
import { logger } from "./infrastructure/logger";
import { sendApplicationConfirmation } from "./infrastructure/email";

const queueName = "job-board-events";
const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: false });
connection.on("error", (error) => logger.error({ err: error }, "Worker Redis connection error"));
const queue = new Queue(queueName, { connection });

async function dispatchOutbox(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const events = await client.query<{ id: string; event_type: string; payload: Record<string, unknown> }>(
      `SELECT id, event_type, payload FROM outbox_events
       WHERE published_at IS NULL AND available_at <= now()
       ORDER BY created_at LIMIT 25 FOR UPDATE SKIP LOCKED`,
    );
    for (const event of events.rows) {
      try {
        await queue.add(event.event_type, event.payload, {
          jobId: event.id,
          attempts: 5,
          backoff: { type: "exponential", delay: 1_000 },
          removeOnComplete: 1_000,
          removeOnFail: 5_000,
        });
        await client.query("UPDATE outbox_events SET published_at = now(), attempts = attempts + 1 WHERE id = $1", [event.id]);
      } catch (error) {
        await client.query("UPDATE outbox_events SET attempts = attempts + 1, available_at = now() + interval '10 seconds' WHERE id = $1", [event.id]);
        logger.error({ err: error, eventId: event.id }, "Could not dispatch outbox event");
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function processEvent(job: { name: string; data: { applicationId?: string } }): Promise<void> {
  if (job.name !== "application.submitted" || !job.data.applicationId) {
    logger.warn({ jobName: job.name }, "Unknown background job");
    return;
  }
  const result = await pool.query<{ email: string; applicant_name: string; job_title: string; company_name: string }>(
    `SELECT u.email, u.name AS applicant_name, j.title AS job_title, c.name AS company_name
     FROM applications a JOIN users u ON u.id = a.applicant_id JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id
     WHERE a.id = $1`, [job.data.applicationId]);
  const application = result.rows[0];
  if (!application) return;
  await sendApplicationConfirmation({ to: application.email, name: application.applicant_name, jobTitle: application.job_title, companyName: application.company_name });
  logger.info({ applicationId: job.data.applicationId }, "Application confirmation email sent");
}

async function start(): Promise<void> {
  await Promise.all([pool.query("SELECT 1"), connection.ping()]);
  const worker = new Worker(queueName, processEvent, { connection, concurrency: 5 });
  worker.on("completed", (job) => logger.info({ jobId: job.id, name: job.name }, "Background job completed"));
  worker.on("failed", (job, error) => logger.error({ jobId: job?.id, err: error }, "Background job failed"));
  logger.info("Background worker started");

  const timer = setInterval(() => {
    void dispatchOutbox().catch((error) => logger.error({ err: error }, "Outbox dispatch failed"));
  }, 1_000);
  void dispatchOutbox().catch((error) => logger.error({ err: error }, "Initial outbox dispatch failed"));

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down worker");
    clearInterval(timer);
    await worker.close();
    await queue.close();
    await Promise.all([pool.end(), connection.quit()]);
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

start().catch((error) => {
  logger.fatal({ err: error }, "Worker startup failed");
  process.exit(1);
});
