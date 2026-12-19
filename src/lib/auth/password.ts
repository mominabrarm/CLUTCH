import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

const BCRYPT_SALT_ROUNDS = 10;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export function generateTemporaryPassword(): string {
  return randomBytes(9).toString("base64url");
}
