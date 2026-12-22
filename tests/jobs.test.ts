import { describe, expect, it } from "vitest";
import { createJobSchema, decodeJobCursor, encodeJobCursor } from "../src/modules/jobs/jobs.schema";

describe("job validation and cursors", () => {
  it("requires useful job details", () => {
    expect(createJobSchema.safeParse({ title: "Dev", description: "Too short", location: "KTM" }).success).toBe(false);
    expect(createJobSchema.safeParse({ title: "Backend Developer", description: "Build and maintain backend services and APIs.", location: "Kathmandu" }).success).toBe(true);
  });

  it("round trips a stable timestamp and id cursor", () => {
    const cursor = encodeJobCursor("2026-12-20T12:00:00.000Z", "4e834f04-95c9-46e3-8313-6e32e111f4b9");
    expect(decodeJobCursor(cursor)).toEqual({ createdAt: "2026-12-20T12:00:00.000Z", id: "4e834f04-95c9-46e3-8313-6e32e111f4b9" });
    expect(() => decodeJobCursor("not-a-cursor")).toThrow();
  });
});
