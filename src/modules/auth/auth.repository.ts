import type { Pool } from "pg";
import type { RegisterInput } from "./auth.schema";
import type { UserRole } from "../../shared/auth";

export interface UserRow { id: string; email: string; name: string; role: UserRole; password_hash?: string }

export async function createUser(pool: Pool, input: RegisterInput, passwordHash: string): Promise<UserRow> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<UserRow>(
      "INSERT INTO users (email, name, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, email, name, role",
      [input.email, input.name, passwordHash, input.role],
    );
    const user = result.rows[0]!;
    if (input.role === "recruiter" && input.companyName) {
      const company = await client.query<{ id: string }>("INSERT INTO companies (name) VALUES ($1) RETURNING id", [input.companyName]);
      await client.query("INSERT INTO company_members (company_id, user_id, role) VALUES ($1, $2, 'owner')", [company.rows[0]!.id, user.id]);
    }
    await client.query("COMMIT");
    return user;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function findUserByEmail(pool: Pool, email: string): Promise<UserRow | undefined> {
  const result = await pool.query<UserRow>("SELECT id, email, name, role, password_hash FROM users WHERE email = $1", [email]);
  return result.rows[0];
}

export async function storeRefreshToken(pool: Pool, userId: string, hash: string, expiresAt: Date): Promise<void> {
  await pool.query("INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)", [userId, hash, expiresAt]);
}

export async function rotateRefreshToken(pool: Pool, currentHash: string, nextHash: string, expiresAt: Date): Promise<UserRow | undefined> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const token = await client.query<{ user_id: string }>(
      "SELECT user_id FROM refresh_tokens WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now() FOR UPDATE",
      [currentHash],
    );
    const userId = token.rows[0]?.user_id;
    if (!userId) {
      await client.query("ROLLBACK");
      return undefined;
    }
    await client.query("UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1", [currentHash]);
    const user = await client.query<UserRow>("SELECT id, email, name, role FROM users WHERE id = $1", [userId]);
    if (!user.rows[0]) {
      await client.query("ROLLBACK");
      return undefined;
    }
    await client.query("INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)", [userId, nextHash, expiresAt]);
    await client.query("COMMIT");
    return user.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function revokeRefreshToken(pool: Pool, hash: string): Promise<void> {
  await pool.query("UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL", [hash]);
}
