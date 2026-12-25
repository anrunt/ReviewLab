import { createInterface } from "node:readline/promises";
import type { DatabaseSync } from "node:sqlite";
import { Writable } from "node:stream";
import { getDataDir } from "@review-lab/reviewer/auth";
import { hasAdministrator, openDatabase } from "./database.js";
import { hashPassword, passwordBodyLimit, passwordValidationError } from "./password.js";

if (import.meta.main) {
  try {
    const error = await run();

    if (error) {
      console.error(error);
      process.exitCode = 1;
    } else {
      console.log("Administrator password reset. All sessions have been revoked.");
    }
  } catch {
    console.error("Could not reset the administrator password. Check the database and DATA_DIR permissions.");
    process.exitCode = 1;
  }
}

async function run() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    return "Password reset requires an interactive terminal.";
  }

  using database = openDatabase(getDataDir());

  if (!hasAdministrator(database)) {
    return "Complete initial setup before resetting the administrator password.";
  }

  const controller = new AbortController();
  const cancel = () => controller.abort();

  const output = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });

  const terminal = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  terminal.on("SIGINT", cancel);
  terminal.on("close", cancel);
  process.on("SIGINT", cancel);

  try {
    process.stdout.write("New administrator password (at least 15 characters, input hidden): ");
    const password = await terminal.question("", { signal: controller.signal });
    process.stdout.write("\nConfirm new password (input hidden): ");
    const confirmPassword = await terminal.question("", { signal: controller.signal });
    console.log();

    const error = passwordValidationError(password, confirmPassword);

    if (error) {
      return error;
    }

    if (Buffer.byteLength(JSON.stringify({ password, confirmPassword })) > passwordBodyLimit) {
      return "This password is too long. Try a shorter one.";
    }

    const hash = await hashPassword(password);
    controller.signal.throwIfAborted();

    if (!resetPassword(database, hash)) {
      return "Complete initial setup before resetting the administrator password.";
    }
  } catch (error) {
    if (controller.signal.aborted) {
      return "\nPassword reset cancelled.";
    }

    throw error;
  } finally {
    process.off("SIGINT", cancel);
    terminal.close();
    output.end();
  }
}

export function resetPassword(database: DatabaseSync, passwordHash: string): boolean {
  database.exec("BEGIN IMMEDIATE");

  try {
    const result = database.prepare("UPDATE administrator SET password_hash = ? WHERE id = 1").run(passwordHash);

    if (result.changes === 0) {
      database.exec("ROLLBACK");

      return false;
    }

    database.exec("DELETE FROM admin_session");
    database.exec("COMMIT");

    return true;
  } catch (error) {
    if (database.isTransaction) {
      database.exec("ROLLBACK");
    }

    throw error;
  }
}
