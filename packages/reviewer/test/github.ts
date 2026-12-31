import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import { join } from "node:path";
import { create } from "tar";
import { Agent, getGlobalDispatcher, Pool, setGlobalDispatcher } from "undici";

type Fixture = {
  repo?: string;
  title?: string;
  files: unknown[];
  diff: string;
  finalHead?: string | null;
  mergeSha?: string;
  content?: { path: string; text: string };
  archive?: Buffer | ((response: ServerResponse) => void);
  denied?: "access" | "rate-limit";
};

const githubToken = "synthetic-github-token";

export async function startGitHub(fixture: Fixture) {
  const repo = { name: fixture.repo ?? "example", owner: { login: "owner" } };
  const base = { repo, sha: "a".repeat(40) };
  const head = { repo, sha: "b".repeat(40) };
  const mergeSha = fixture.mergeSha ?? base.sha;

  const pr = {
    number: 1, html_url: `https://github.com/owner/${repo.name}/pull/1`, title: fixture.title ?? "Update greeting", body: null,
    base, head, changed_files: fixture.files.length, additions: 1, deletions: 1,
  };

  const api = `/repos/owner/${repo.name}`;
  const requests: string[] = [];
  const pages: number[] = [];
  const archiveRefs: string[] = [];
  const contentRefs: string[] = [];
  const unexpected: string[] = [];
  let sentDiff = false;

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", baseUrl);
    const path = decodeURIComponent(url.pathname);
    requests.push(path);
    response.setHeader("Content-Type", "application/json");

    if (request.method !== "GET" || request.headers.authorization !== `token ${githubToken}`) {
      unexpected.push(`Invalid method or authorization for ${path}`);
      response.writeHead(401);
      response.end("{}");

      return;
    }

    if (path === api + "/pulls/1") {
      if (fixture.denied) {
        response.writeHead(403, { "x-ratelimit-remaining": fixture.denied === "rate-limit" ? "0" : "10" });
        response.end("{}");

        return;
      }

      if (request.headers.accept === "application/vnd.github.diff") {
        sentDiff = true;
        response.setHeader("Content-Type", "application/vnd.github.diff; charset=utf-8");
        response.end(fixture.diff);

        return;
      }

      const sha = sentDiff && fixture.finalHead !== undefined ? fixture.finalHead : head.sha;
      response.end(JSON.stringify({ ...pr, head: { repo, sha } }));

      return;
    }

    if (path === api + "/pulls/1/files" && url.searchParams.get("per_page") === "100") {
      const page = Number(url.searchParams.get("page") ?? 1);
      pages.push(page);

      if (page * 100 < fixture.files.length) {
        url.searchParams.set("page", String(page + 1));
        response.setHeader("Link", `<${url}>; rel="next"`);
      }

      response.end(JSON.stringify(fixture.files.slice((page - 1) * 100, page * 100)));

      return;
    }

    if (path === api + "/compare/" + base.sha + "..." + head.sha) {
      response.end(JSON.stringify({ merge_base_commit: { sha: mergeSha } }));

      return;
    }

    if (fixture.content && path === api + "/contents/" + fixture.content.path) {
      const ref = url.searchParams.get("ref") ?? "";
      contentRefs.push(ref);
      const content = ref === mergeSha ? fixture.content.text : "different current base content\n";
      response.end(JSON.stringify({ type: "file", encoding: "base64", content: Buffer.from(content).toString("base64"), size: Buffer.byteLength(content) }));

      return;
    }

    if (fixture.archive && path === api + "/tarball/" + head.sha) {
      archiveRefs.push(head.sha);
      response.setHeader("Content-Type", "application/gzip");

      if (typeof fixture.archive === "function") {
        fixture.archive(response);
      } else {
        response.end(fixture.archive);
      }

      return;
    }

    unexpected.push(path);
    response.writeHead(404);
    response.end("{}");
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const previous = getGlobalDispatcher();

  const local = new Agent({
    factory(origin) {
      const url = new URL(origin);

      if (url.hostname !== "127.0.0.1" || url.protocol !== "http:") {
        unexpected.push(url.origin);
        throw new Error("External HTTP request blocked");
      }

      return new Pool(origin);
    },
  });

  setGlobalDispatcher(local);

  return {
    options: { githubToken, githubApiBaseUrl: baseUrl },
    pr, pages, archiveRefs, contentRefs, requests,
    async [Symbol.asyncDispose]() {
      setGlobalDispatcher(previous);
      server.closeAllConnections();
      await server[Symbol.asyncDispose]();
      await local.destroy();
      assert.deepEqual(unexpected, []);
    },
  };
}

export async function startReviewGitHub(home: string, change: {
  repo?: string;
  title?: string;
  filePath?: string;
  before?: string;
  after?: string;
  serveArchive?: (response: ServerResponse) => void;
} = {}) {
  const { repo = "example", filePath = "greeting.txt", before = "Hi", after = "Hello\n" } = change;
  const file = { filename: filePath, sha: "b".repeat(40), status: "modified", additions: 1, deletions: 1, changes: 2 };
  const diff = `diff --git a/${filePath} b/${filePath}\n--- a/${filePath}\n+++ b/${filePath}\n@@ -1 +1 @@\n-${before}\n+${after}`;

  let archive: Fixture["archive"] = change.serveArchive;

  if (!archive) {
    await mkdir(join(home, repo), { recursive: true });
    await writeFile(join(home, repo, filePath), after);
    archive = await create({ cwd: home, gzip: true }, [repo]).concat();
  }

  return startGitHub({ repo, title: change.title, files: [file], diff, archive });
}
