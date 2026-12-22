import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createFilesystemResumeStorage } from "../src/infrastructure/storage";

describe("filesystem resume storage", () => {
  it("streams files to a safe local path and reads them back", async () => {
    const root = await mkdtemp(join(tmpdir(), "async-job-board-storage-"));
    try {
      const storage = createFilesystemResumeStorage(root);
      const key = "resumes/user-id/resume.pdf";
      const content = Buffer.from("%PDF-1.7 sample resume");
      await storage.put(key, Readable.from(content), content.length);
      expect(await readFile(join(root, key))).toEqual(content);

      const downloaded = await storage.get(key);
      const chunks: Buffer[] = [];
      for await (const chunk of downloaded) chunks.push(Buffer.from(chunk));
      expect(Buffer.concat(chunks)).toEqual(content);
      await storage.delete(key);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects keys that escape the storage root", async () => {
    const root = await mkdtemp(join(tmpdir(), "async-job-board-storage-"));
    try {
      const storage = createFilesystemResumeStorage(root);
      await expect(storage.put("../outside.pdf", Readable.from("%PDF-"), 5)).rejects.toThrow("Invalid resume object key");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
