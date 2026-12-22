import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email().transform((value) => value.toLowerCase()),
  password: z.string().min(10).max(72).refine((value) => Buffer.byteLength(value, "utf8") <= 72, { message: "Password must be at most 72 UTF-8 bytes" }),
  role: z.enum(["applicant", "recruiter"]).default("applicant"),
  companyName: z.string().trim().min(2).max(150).optional(),
}).refine((value) => value.role !== "recruiter" || Boolean(value.companyName), {
  path: ["companyName"], message: "Recruiters must provide a company name",
});

export const loginSchema = z.object({ email: z.email().transform((value) => value.toLowerCase()), password: z.string().min(1) });
export const refreshSchema = z.object({ refreshToken: z.string().min(32) });

export type RegisterInput = z.infer<typeof registerSchema>;
