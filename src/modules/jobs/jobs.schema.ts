import { z } from "zod";

export const createJobSchema = z.object({
  companyId: z.uuid().optional(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(20).max(20_000),
  location: z.string().trim().min(2).max(160),
  status: z.enum(["draft", "open"]).default("open"),
});

export const updateJobSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(20).max(20_000).optional(),
  location: z.string().trim().min(2).max(160).optional(),
  status: z.enum(["draft", "open", "closed"]).optional(),
}).refine((value) => Object.keys(value).length > 0, { message: "At least one field must be provided" });

export const listJobsSchema = z.object({
  location: z.string().trim().max(160).optional(),
  search: z.string().trim().max(160).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(512).optional(),
});

export const jobIdSchema = z.uuid();

export function encodeJobCursor(createdAt: string | Date, id: string): string {
  return Buffer.from(JSON.stringify({ createdAt: new Date(createdAt).toISOString(), id })).toString("base64url");
}

export function decodeJobCursor(cursor: string): { createdAt: string; id: string } {
  try {
    const parsed = z.object({ createdAt: z.iso.datetime(), id: z.uuid() }).parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
    return parsed;
  } catch {
    throw new z.ZodError([{ code: "custom", path: ["cursor"], message: "Cursor is invalid" }]);
  }
}
