import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Pool } from "pg";
import { HttpError } from "../../shared/errors";
import { signAccessToken, type AuthUser } from "../../shared/auth";
import type { RegisterInput } from "./auth.schema";
import { createUser, findUserByEmail, rotateRefreshToken, storeRefreshToken, revokeRefreshToken } from "./auth.repository";

export interface AuthConfig { secret: string; accessTtl: string; refreshDays: number }
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const newRefreshToken = () => randomBytes(48).toString("base64url");

export class AuthService {
  constructor(private readonly pool: Pool, private readonly config: AuthConfig) {}

  private async issue(user: AuthUser, refreshToken = newRefreshToken()) {
    const expiresAt = new Date(Date.now() + this.config.refreshDays * 86_400_000);
    await storeRefreshToken(this.pool, user.id, digest(refreshToken), expiresAt);
    return { accessToken: signAccessToken(user, this.config.secret, this.config.accessTtl), refreshToken, tokenType: "Bearer" as const, expiresIn: this.config.accessTtl };
  }

  async register(input: RegisterInput) {
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await createUser(this.pool, input, passwordHash);
    const tokens = await this.issue({ id: user.id, email: user.email, role: user.role });
    return { user: { id: user.id, email: user.email, name: user.name, role: user.role }, ...tokens };
  }

  async login(email: string, password: string) {
    const user = await findUserByEmail(this.pool, email);
    if (!user?.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
      throw new HttpError(401, "Email or password is incorrect", "invalid_credentials");
    }
    const tokens = await this.issue({ id: user.id, email: user.email, role: user.role });
    return { user: { id: user.id, email: user.email, name: user.name, role: user.role }, ...tokens };
  }

  async refresh(refreshToken: string) {
    const nextToken = newRefreshToken();
    const expiresAt = new Date(Date.now() + this.config.refreshDays * 86_400_000);
    const user = await rotateRefreshToken(this.pool, digest(refreshToken), digest(nextToken), expiresAt);
    if (!user) throw new HttpError(401, "Refresh token is invalid or expired", "invalid_refresh_token");
    return { user: { id: user.id, email: user.email, name: user.name, role: user.role }, accessToken: signAccessToken({ id: user.id, email: user.email, role: user.role }, this.config.secret, this.config.accessTtl), refreshToken: nextToken, tokenType: "Bearer" as const, expiresIn: this.config.accessTtl };
  }

  async logout(refreshToken: string) { await revokeRefreshToken(this.pool, digest(refreshToken)); }
}
