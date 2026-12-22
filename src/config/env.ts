import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1).default("postgres://jobboard:jobboard@localhost:5432/jobboard"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  JWT_ACCESS_SECRET: z.string().min(32).default("local-development-secret-change-before-deploying-1234"),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  S3_ENDPOINT: z.string().url().default("http://localhost:9000"),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().default("job-board-resumes"),
  S3_ACCESS_KEY: z.string().default("rustfsadmin"),
  S3_SECRET_KEY: z.string().default("rustfsadmin"),
  S3_FORCE_PATH_STYLE: z.stringbool().default(true),
  STORAGE_DRIVER: z.enum(["filesystem", "s3"]).default("filesystem"),
  LOCAL_STORAGE_DIR: z.string().default(".local/resumes"),
  UPLOAD_TMP_DIR: z.string().default("/tmp/async-job-board-uploads"),
  LOG_LEVEL: z.string().default("info"),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_SECURE: z.stringbool().default(false),
  SMTP_USER: z.string().default(""),
  SMTP_PASSWORD: z.string().default(""),
  SMTP_FROM: z.email().default("no-reply@jobboard.local"),
});

export const env = schema.parse(process.env);
if (env.NODE_ENV === "production" && /local-development|replace-this/i.test(env.JWT_ACCESS_SECRET)) {
  throw new Error("JWT_ACCESS_SECRET must be changed before running in production");
}
