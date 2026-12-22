import { describe, expect, it } from "vitest";
import { hasPdfMagicBytes, createApplicationSchema } from "../src/modules/applications/applications.schema";

describe("application input validation", () => {
  it("accepts a PDF signature and rejects a renamed non-PDF file", () => {
    expect(hasPdfMagicBytes(Buffer.from("%PDF-1.7 test"))).toBe(true);
    expect(hasPdfMagicBytes(Buffer.from("<html>"))).toBe(false);
  });

  it("requires a UUID job id", () => {
    expect(createApplicationSchema.safeParse({ jobId: "bad-id" }).success).toBe(false);
    expect(createApplicationSchema.safeParse({ jobId: "4e834f04-95c9-46e3-8313-6e32e111f4b9" }).success).toBe(true);
  });
});
