<p align="center">
  <img src="apps/web/src/mark.svg" width="56" height="56" alt="Review Lab" />
</p>

<h1 align="center">Review Lab</h1>

<p align="center">
  <strong>Self-hosted, crash-resumable AI pull request reviewer built to catch real bugs—not style nits.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/status-active%20development-4f39f6" alt="Status: Active Development" />
  <img src="https://img.shields.io/badge/node-26-339933" alt="Node.js 26" />
  <img src="https://img.shields.io/badge/TypeScript-7%20(strict)-3178c6" alt="TypeScript 7" />
  <img src="https://img.shields.io/badge/Docker-AMD64%20%2F%20ARM64-2496ed" alt="Docker AMD64 / ARM64" />
</p>

---

> **Work in Progress:** Review Lab is under active development on `feature/automatic-review`. The durable review engine, developer CLI, admin panel, authentication, OpenAI OAuth, GitHub App registration, and multi-arch Docker release pipeline are implemented. Automated webhook-driven PR reviews and GitHub comment publishing are currently being built—full setup and self-hosting instructions will follow once v1 is complete.

## What Is Review Lab?

Most AI code review tools pipe a raw git diff into an LLM prompt and post noisy stylistic suggestions. **Review Lab** takes a different approach:

- **Bug-first review contract:** Every finding must identify a concrete bug introduced by the PR—complete with exact file and line location, trigger scenario, impact, and a verified fix. Empty findings are valid; style nitpicks and filler praise are not.
- **Full codebase context, read-only:** Instead of reviewing a diff in isolation, the agent inspects a pinned snapshot of the repository at the PR's `head.sha` (using ripgrep search, file listing, and line-range reads) and fetches individual files from the PR's `merge_base` on demand—with zero shell execution and zero write access.
- **Self-hosted in a single container:** Designed for individuals and organizations that want full control over private code and model usage. Runs as a single non-root Docker container with embedded SQLite, Git, and ripgrep—no external database, Redis, or central proxy service required.

## Key Engineering Highlights

### Durable, Crash-Resumable Execution
Long-running agentic reviews shouldn't lose progress or re-burn tokens if a process crashes or restarts mid-analysis.
- Powered by [`pi-durable`](https://www.npmjs.com/package/@earendil-works/pi-durable), each review gets an isolated UUID workspace (`reviews/<uuid>/conversation.sqlite` + `snapshot/`) and a process-level lock (`processLock`) to prevent concurrent resume races.
- Review identity is pinned to immutable SHAs (`head`, `base`, `merge_base`) and the exact system prompt used at start; automatic context compaction keeps long analyses running without hitting context limits.
- If a validated report was already persisted before a crash, recovery reads the saved report directly instead of making another model call.

### Validated Output & Verified Fixes
The model cannot return free-form markdown and hope for the best.
- Every report is strictly validated against a Zod schema (`summary`, `findings[]`, `limitations` for partial reviews).
- Each finding's fix must be either a **single-file diff (≤ 30 changed lines)** verified as applicable against the actual snapshot without modifying repository files, or a **standalone remediation prompt** for larger multi-file changes.
- Invalid outputs receive at most **one** persisted correction retry in the same conversation—restarts never reset the retry counter.

### Security-First Self-Hosting
- **Private per-instance GitHub App:** Registered directly via the [GitHub App Manifest](https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest) flow so each instance owns its own credentials and webhooks with no shared third-party proxy.
- **Hardened admin panel:** First boot generates a 15-minute one-time setup code stored `0600` on disk. Passwords require ≥ 15 characters and are hashed with native Node.js `argon2id` + timing-safe verification, rate-limited login attempts, HTTP-only `SameSite=Lax` sessions, strict `Origin`/`Content-Type` CSRF checks, HSTS/security headers, and a host-only `reset-password` CLI that revokes all active sessions.
- **Safe repository inspection:** Snapshot file tools resolve paths with `realpath` to block path traversal and symlink escapes outside the snapshot directory.
- **Remote VPS OpenAI OAuth:** Keeps OAuth tokens `0600` on the server (with API keys disabled in review runtimes) and supports completing remote Sign-in-with-ChatGPT directly in the HTTPS panel or via a one-time `ssh -L` loopback tunnel.

### Deterministic Verification & Quality Gates
- End-to-end tests in `node:test` cover full review lifecycles, mid-flight process interruption and restart recovery, concurrency locks, patch validation, snapshot safety, and server auth/OAuth/GitHub App flows—without calling live LLM APIs.
- CI enforces `oxlint --max-warnings 0`, strict TypeScript (`strict` + `noUncheckedIndexedAccess`), and the full test suite on every PR and branch push, alongside a native AMD64 + ARM64 GHCR release workflow.

## Architecture

```mermaid
flowchart LR
    GH["GitHub (PRs, Tarballs, Webhooks)"]
    Admin["Administrator Browser"]
    CLI["Developer CLI (apps/cli)"]

    subgraph Container["Review Lab Container (Single Process)"]
        Web["Admin Panel (apps/web · React + TanStack Router)"]
        Server["HTTP Server (apps/server · Hono + SQLite)"]
        Engine["Review Engine (packages/reviewer · pi-durable + ripgrep)"]
        Store[("Persistent Volume · /data · SQLite + Snapshots")]
    end

    OpenAI["OpenAI (OAuth Runtime)"]

    Admin -->|"HTTPS (Caddy or Reverse Proxy)"| Web
    Web --> Server
    GH <-->|"GitHub App Manifest / API / Webhooks*"| Server
    Server --> Engine
    CLI -->|"Shared workspace package"| Engine
    Engine <--> Store
    Server <--> Store
    Engine <--> OpenAI
```

<sub>*Webhook ingestion and PR comment publishing are currently in progress (see roadmap below).</sub>

### Monorepo Structure

Built with **pnpm workspaces** so the server and local CLI execute the exact same review engine directly:

| Package | Role |
|---|---|
| [`packages/reviewer`](packages/reviewer) | Core durable review engine: GitHub PR/snapshot ingestion, read-only snapshot & `merge_base` tools, `pi-durable` conversation lifecycle, report & diff validation, crash recovery. |
| [`apps/server`](apps/server) | Hono HTTP server, embedded `node:sqlite` state, first-boot setup, Argon2id admin sessions, OpenAI OAuth flow, GitHub App manifest registration, and upcoming durable review queue. |
| [`apps/web`](apps/web) | React 19 + TanStack Router + Tailwind CSS v4 administrator panel served directly by the Hono server in production. |
| [`apps/cli`](apps/cli) | Local developer CLI (`review`, `resume`, `retry`, `auth`) for running and inspecting reviews without publishing to GitHub. |

## Current Status & Roadmap

Progress is tracked in-repo using a custom dependency-aware Markdown tracker (`pnpm tracker`).

### Completed
- [x] **Core Durable Review Engine & CLI** — Snapshot extraction, read-only ripgrep/file/`merge_base` tools, strict Zod report contract, diff applicability verification, single persisted correction retry, `review` / `resume` / `retry` / `auth` CLI.
- [x] **Monorepo Extraction & Crash-Safe Report Recovery** — Shared `@review-lab/reviewer` package across CLI and server; recovery of persisted reports even if interrupted before conversation completion.
- [x] **Server Foundation & Admin Auth** — Hono API + React SPA, 15-minute one-time setup code, Argon2id password auth, rate limiting, session management, and Docker host `reset-password` command.
- [x] **OpenAI OAuth (Local & Remote VPS)** — Browser sign-in flow with masked callback URL paste and optional `ssh -L` loopback forwarding, automatic token refresh on the server.
- [x] **Private GitHub App Registration** — One-click GitHub App creation via Manifest flow with state verification and persistent credentials.
- [x] **Container Distribution & HTTPS Deployments** — Non-root multi-arch (`linux/amd64`, `linux/arm64`) GHCR release pipeline + standalone Docker Compose configs (bring-your-own proxy or bundled Caddy with automatic HTTPS).
- [x] **Engineering Guardrails & Deterministic Test Suite** — Strict TypeScript, Oxlint (`--max-warnings 0`), `node:test` scenario suite for crash/restart/concurrency/patch recovery, and required CI checks.

### In Progress — Automatic Review v1
- [ ] **GitHub App Installation & Repo Selection** — Installation status view and scoped repository listing in the admin panel.
- [ ] **Webhook Ingestion & Durable Job Queue** — Verified `pull_request` webhook handling persisted to SQLite before acknowledgement, PR readiness lifecycle (draft / ready / closed / reopened), and configurable bot-PR filtering.
- [ ] **Automated Execution & Concurrency Control** — Configurable parallel review limit (`1..N` or `Unlimited`), first-comment confirmation before burning model tokens, and immediate cancellation + snapshot cleanup on revoked repository access.
- [ ] **PR Comment Publishing & Panel Report View** — Single updated PR comment per review with collapsible diffs/prompts, long-report summary fallback linking to the full report in the admin panel, and instance-wide EN/PL report language selection.
- [ ] **Server Restart & GitHub Outage Resilience** — Automatic queue/publication recovery across restarts, 24-hour backoff retry schedule respecting GitHub rate limits, deleted-comment recovery, and manual retry actions in the panel.

### Planned Beyond v1
- [ ] **Sandboxed Agent Execution** — Isolate the review agent so it can safely run the target repository's code and test suite.
- [ ] **Incremental PR Re-Review** — Reuse prior findings across subsequent commits and support on-demand comment triggers.
- [ ] **Shared Snapshot Cache & Automated Fix Sessions** — Speed up repeated reviews and allow triggering follow-up fix sessions from PR comments.

## Tech Stack

- **Runtime & Language:** Node.js 26 (`node:sqlite`, `node:crypto` Argon2id, `node:test`, Explicit Resource Management `using`), TypeScript 7 (`strict`, `noUncheckedIndexedAccess`)
- **Backend & Agent Engine:** Hono 5, `@earendil-works/pi-durable`, `@vscode/ripgrep`, Octokit, Zod 4
- **Frontend:** React 19, TanStack Router, Tailwind CSS v4, Vite 8
- **Tooling & Deployment:** pnpm 12 workspaces, Oxlint (`--max-warnings 0`), Docker multi-stage & multi-arch builds (GHCR), Caddy, GitHub Actions
