import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { getDataDir } from "@review-lab/reviewer/auth";
import { readConfig } from "../src/config.js";

test("config:data-dir", (t) => {
  t.mock.property(process, "env", {});

  const defaultConfig = readConfig(false);
  assert.equal(defaultConfig.DATA_DIR, getDataDir());

  process.env.DATA_DIR = "  ./data  ";
  assert.equal(readConfig(false).DATA_DIR, resolve("data"));
  assert.equal(readConfig(false).DATA_DIR, getDataDir());

  for (const invalid of ["", "   ", "\t\n"]) {
    process.env.DATA_DIR = invalid;
    assert.throws(() => readConfig(false), /Invalid DATA_DIR/);
  }
});

test("config:docker-origin", (t) => {
  t.mock.property(process, "env", { ...process.env });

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
