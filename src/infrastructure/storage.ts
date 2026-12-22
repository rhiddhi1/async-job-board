import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "../config/env";

const client = new S3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  forcePathStyle: env.S3_FORCE_PATH_STYLE,
  credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
});

export interface ResumeStorage {
  put(key: string, body: NodeJS.ReadableStream, contentLength: number): Promise<void>;
  get(key: string): Promise<NodeJS.ReadableStream>;
  delete(key: string): Promise<void>;
}

const s3ResumeStorage: ResumeStorage = {
  async put(key, body, contentLength) {
    await client.send(new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      Body: body as never,
      ContentLength: contentLength,
      ContentType: "application/pdf",
    }));
  },
  async get(key) {
    const result = await client.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    if (!result.Body) throw new Error("Resume object has no body");
    return result.Body as NodeJS.ReadableStream;
  },
  async delete(key) {
    await client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  },
};

function safeLocalPath(root: string, key: string): string {
  const absoluteRoot = resolve(root);
  const target = resolve(absoluteRoot, key);
  if (target === absoluteRoot || !target.startsWith(`${absoluteRoot}${sep}`)) {
    throw new Error("Invalid resume object key");
  }
  return target;
}

export function createFilesystemResumeStorage(root: string): ResumeStorage {
  return {
    async put(key, body) {
      const target = safeLocalPath(root, key);
      await mkdir(dirname(target), { recursive: true });
      await pipeline(body as Readable, createWriteStream(target, { flags: "wx" }));
    },
    async get(key) {
      return createReadStream(safeLocalPath(root, key));
    },
    async delete(key) {
      await unlink(safeLocalPath(root, key));
    },
  };
}

export const resumeStorage: ResumeStorage = env.STORAGE_DRIVER === "filesystem"
  ? createFilesystemResumeStorage(env.LOCAL_STORAGE_DIR)
  : s3ResumeStorage;

export async function ensureResumeBucket(): Promise<void> {
  if (env.STORAGE_DRIVER !== "s3") return;
  const { HeadBucketCommand, CreateBucketCommand } = await import("@aws-sdk/client-s3");
  let lastError: unknown;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await client.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
      return;
    } catch (headError) {
      try {
        await client.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET }));
        return;
      } catch (createError) {
        lastError = createError;
        // Another API instance may have created the bucket between HeadBucket and CreateBucket.
        try {
          await client.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
          return;
        } catch {
          lastError = headError;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
  }
  throw new Error(`Could not initialize resume bucket ${env.S3_BUCKET}`, { cause: lastError });
}
