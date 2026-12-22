import { z } from "zod";

export const createApplicationSchema = z.object({ jobId: z.uuid() });
export const updateApplicationStatusSchema = z.object({ status: z.enum(["reviewing", "rejected", "accepted"]) });
export const applicationIdSchema = z.uuid();

export function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  return Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-";
}
