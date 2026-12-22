import type { Request } from "express";
import jwt from "jsonwebtoken";
import { HttpError } from "./errors";

export type UserRole = "applicant" | "recruiter" | "admin";
export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export function signAccessToken(user: AuthUser, secret: string, expiresIn: string): string {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, secret, { expiresIn: expiresIn as jwt.SignOptions["expiresIn"] });
}

export function verifyAccessToken(token: string, secret: string): AuthUser {
  try {
    const decoded = jwt.verify(token, secret);
    if (typeof decoded === "string" || !decoded.sub || !decoded.email || !decoded.role) {
      throw new Error("Invalid token payload");
    }
    if (!["applicant", "recruiter", "admin"].includes(String(decoded.role))) {
      throw new Error("Invalid role");
    }
    return { id: String(decoded.sub), email: String(decoded.email), role: decoded.role as UserRole };
  } catch {
    throw new HttpError(401, "Missing or invalid access token", "unauthorized");
  }
}
