import assert from "node:assert/strict";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { getDataDir } from "@review-lab/reviewer/auth";
import { readConfig } from "../src/config.js";

test("config:data-dir", (t) => {
  const sandbox = mkdtempDisposableSync(join(tmpdir(), "review-lab-config-"));
  t.after(() => sandbox[Symbol.dispose]());
  restoreEnv(t, ["HOME", "HOST", "PORT", "DATA_DIR", "PUBLIC_URL"]);

  process.env.HOME = sandbox.path;
  delete process.env.HOST;
  delete process.env.PORT;
  delete process.env.DATA_DIR;
  delete process.env.PUBLIC_URL;

  const defaultConfig = readConfig(false);
  assert.equal(defaultConfig.DATA_DIR, getDataDir());
  assert.equal(defaultConfig.DATA_DIR, join(sandbox.path, ".local", "share", "reviewLab"));

  const customDir = join(sandbox.path, "data");
  process.env.DATA_DIR = `  ${customDir}  `;
  assert.equal(readConfig(false).DATA_DIR, resolve(customDir));
  assert.equal(readConfig(false).DATA_DIR, getDataDir());

  process.env.DATA_DIR = relative(process.cwd(), customDir);
  assert.equal(readConfig(false).DATA_DIR, resolve(customDir));
  assert.equal(readConfig(false).DATA_DIR, getDataDir());

  for (const invalid of ["", "   ", "\t\n"]) {
    process.env.DATA_DIR = invalid;
    assert.throws(() => readConfig(false), /Invalid server configuration\. Check DATA_DIR\./);
  }
});

test("config:docker-origin", (t) => {
  restoreEnv(t, ["HOST", "PORT", "DATA_DIR", "PUBLIC_URL"]);

  delete process.env.DATA_DIR;
  process.env.HOST = "0.0.0.0";
  process.env.PORT = "3000";
  process.env.PUBLIC_URL = "https://review.example.com";

  const production = readConfig(false);
  assert.equal(production.HOST, "0.0.0.0");
  assert.equal(production.PORT, 3000);
  assert.equal(production.PUBLIC_URL.origin, "https://review.example.com");

  process.env.PUBLIC_URL = "http://127.0.0.1:3000";
  assert.equal(readConfig(false).PUBLIC_URL.origin, "http://127.0.0.1:3000");

  for (const invalid of ["", "http://review.example.com", "https://review.example.com/panel"]) {
    process.env.PUBLIC_URL = invalid;
    assert.throws(() => readConfig(false), /Invalid server configuration\. Check PUBLIC_URL\./);
  }
});

function restoreEnv(t: TestContext, keys: readonly string[]) {
  const saved = new Map(keys.map((key) => [key, process.env[key]]));

  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });
}
