import { describe, expect, it } from "vitest";
import { registerSchema } from "../src/modules/auth/auth.schema";

describe("registration validation", () => {
  it("normalizes email and requires a company for recruiter accounts", () => {
    const result = registerSchema.safeParse({ name: "Sam User", email: "SAM@example.com", password: "a-strong-password", role: "applicant" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("sam@example.com");
    expect(registerSchema.safeParse({ name: "Sam User", email: "sam@example.com", password: "a-strong-password", role: "recruiter" }).success).toBe(false);
  });

  it("rejects bcrypt passwords that exceed its byte limit", () => {
    expect(registerSchema.safeParse({ name: "Sam User", email: "sam@example.com", password: "🙂".repeat(19) }).success).toBe(false);
  });
});
