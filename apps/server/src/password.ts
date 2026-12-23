import { argon2, randomBytes } from "node:crypto";
import { promisify } from "node:util";

const deriveKey = promisify(argon2);

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const memory = 64 * 1024;
  const passes = 3;
  const parallelism = 4;

  const key = await deriveKey("argon2id", {
    message: password,
    nonce: salt,
    memory,
    passes,
    parallelism,
    tagLength: 32,
  });

  return [
    "$argon2id",
    "v=19",
    `m=${memory},t=${passes},p=${parallelism}`,
    salt.toString("base64").replaceAll("=", ""),
    key.toString("base64").replaceAll("=", ""),
  ].join("$");
}
