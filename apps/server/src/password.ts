import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const deriveKey = promisify(argon2);

const parameters = { memory: 64 * 1024, passes: 3, parallelism: 4, tagLength: 32 };

const prefix = `$argon2id$v=19$m=${parameters.memory},t=${parameters.passes},p=${parameters.parallelism}$`;

export const passwordBodyLimit = 64 * 1024;

export function passwordValidationError(password: string, confirmation: string) {
  if (Array.from(password).length < 15) {
    return "Use at least 15 characters.";
  }

  if (password !== confirmation) {
    return "Passwords do not match.";
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derivePasswordKey(password, salt);

  return `${prefix}${encode(salt)}$${encode(key)}`;
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (!passwordHash.startsWith(prefix)) {
    return false;
  }

  const [encodedSalt, encodedKey, extra] = passwordHash.slice(prefix.length).split("$");

  if (!encodedSalt || !encodedKey || extra !== undefined) {
    return false;
  }

  const salt = Buffer.from(encodedSalt, "base64");
  const expected = Buffer.from(encodedKey, "base64");

  if (salt.length !== 16 || expected.length !== parameters.tagLength ||
      encode(salt) !== encodedSalt || encode(expected) !== encodedKey) {
    return false;
  }

  const actual = await derivePasswordKey(password, salt);

  return timingSafeEqual(actual, expected);
}

function derivePasswordKey(password: string, salt: Buffer) {
  return deriveKey("argon2id", { ...parameters, message: password, nonce: salt });
}

function encode(bytes: Buffer) {
  return bytes.toString("base64").replaceAll("=", "");
}
