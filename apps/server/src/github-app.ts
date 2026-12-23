import { hash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Hono, MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { Octokit } from "octokit";
import { z } from "zod";
import {
  consumeGitHubAppRegistration,
  getGitHubAppSummary,
  hasGitHubApp,
  saveGitHubApp,
  saveGitHubAppRegistration,
} from "./database.js";

const registrationLifetimeMs = 15 * 60_000;

const defaultGitHubApiBaseUrl = "https://api.github.com";

const defaultGitHubWebOrigin = "https://github.com";

const organizationNamePattern = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;

const manifestRequestSchema = z.discriminatedUnion("accountType", [
  z.object({
    accountType: z.literal("personal"),
    organization: z.string().trim().max(0).optional(),
  }),
  z.object({
    accountType: z.literal("organization"),
    organization: z.string().trim().regex(organizationNamePattern),
  }),
]);

const callbackQuerySchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9._-]{1,256}$/),
  state: z.string().trim().regex(/^[A-Za-z0-9._-]{1,256}$/),
});

const convertedGitHubAppSchema = z.object({
  id: z.number().int().positive(),
  slug: z.string().min(1),
  name: z.string().min(1),
  html_url: z.url(),
  pem: z.string().min(1),
  webhook_secret: z.string().min(1),
  owner: z.object({
    id: z.number().int().positive(),
    login: z.string().min(1),
    type: z.enum(["User", "Organization"]),
  }),
  created_at: z.string().min(1),
});

type ConvertedGitHubApp = z.infer<typeof convertedGitHubAppSchema>;

type ManifestExchangeResult =
  | { status: "ok"; app: ConvertedGitHubApp }
  | { status: "exchange_failed" }
  | { status: "invalid_response" };

export type GitHubAppOptions = {
  apiBaseUrl?: string;
  webOrigin?: string;
};

export function registerGitHubApp(
  app: Hono,
  database: DatabaseSync,
  publicUrl: URL,
  requireAdmin: MiddlewareHandler<{ Variables: { adminToken: string } }>,
  requireJson: MiddlewareHandler,
  options?: GitHubAppOptions,
) {
  const apiBaseUrl = options?.apiBaseUrl ?? defaultGitHubApiBaseUrl;
  const webOrigin = options?.webOrigin ?? defaultGitHubWebOrigin;

  const limitManifestBody = bodyLimit({
    maxSize: 4 * 1024,
    onError: context => context.json({ error: "Request too large." }, 413),
  });

  app.get("/api/github-app/status", requireAdmin, (context) => {
    context.header("Cache-Control", "no-store");
    const registered = getGitHubAppSummary(database);

    if (registered) {
      return context.json({
        status: "needs_installation" as const,
        app: registered,
      });
    }

    const publicHttpsReady = isPublicHttpsUrl(publicUrl);

    return context.json({
      status: "not_registered" as const,
      publicHttpsReady,
      webhookUrl: publicHttpsReady ? buildWebhookUrl(publicUrl) : null,
    });
  });

  app.post("/api/github-app/manifest", requireJson, requireAdmin, limitManifestBody, async (context) => {
    context.header("Cache-Control", "no-store");

    if (!isPublicHttpsUrl(publicUrl)) {
      return context.json({ error: "Configure a public HTTPS PUBLIC_URL before registering a GitHub App." }, 400);
    }

    const body = await context.req.json().catch(() => null);
    const input = manifestRequestSchema.safeParse(body);

    if (!input.success) {
      return context.json({ error: formatManifestInputError(body) }, 400);
    }

    const webhookUrl = buildWebhookUrl(publicUrl);
    const state = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + registrationLifetimeMs;

    const saved = input.data.accountType === "organization"
      ? saveGitHubAppRegistration(database, {
        stateDigest: digestToken(state),
        sessionTokenDigest: digestToken(context.var.adminToken),
        accountType: "organization",
        organization: input.data.organization,
        webhookUrl,
        expiresAt,
      })
      : saveGitHubAppRegistration(database, {
        stateDigest: digestToken(state),
        sessionTokenDigest: digestToken(context.var.adminToken),
        accountType: "personal",
        organization: null,
        webhookUrl,
        expiresAt,
      });

    if (!saved) {
      return context.json({ error: "A GitHub App is already registered for this instance." }, 409);
    }

    const actionUrl = buildGitHubManifestActionUrl(
      webOrigin,
      state,
      input.data.accountType === "organization" ? input.data.organization : null,
    );

    const manifest = JSON.stringify({
      name: "Review Lab",
      url: publicUrl.origin,
      description: "Automatic pull request reviews for this Review Lab instance.",
      redirect_url: new URL("/api/github-app/callback", publicUrl).href,
      hook_attributes: {
        url: webhookUrl,
        active: true,
      },
      public: false,
      default_events: ["pull_request"],
      default_permissions: {
        contents: "read",
        pull_requests: "write",
      },
    });

    return context.json({ actionUrl, manifest });
  });

  app.get("/api/github-app/callback", requireAdmin, async (context) => {
    context.header("Cache-Control", "no-store");

    if (hasGitHubApp(database)) {
      return context.json({ error: "A GitHub App is already registered for this instance." }, 409);
    }

    const query = callbackQuerySchema.safeParse({
      code: context.req.query("code"),
      state: context.req.query("state"),
    });

    if (!query.success) {
      return context.json({ error: "Missing GitHub App registration parameters." }, 400);
    }

    const registration = consumeGitHubAppRegistration(
      database,
      digestToken(query.data.state),
      digestToken(context.var.adminToken),
      Date.now(),
    );

    if (!registration) {
      return context.json({ error: "Invalid or expired GitHub App registration state." }, 403);
    }

    const exchanged = await exchangeManifestCode(query.data.code, apiBaseUrl);

    if (exchanged.status === "exchange_failed") {
      return context.json({ error: "Could not complete GitHub App registration with GitHub." }, 502);
    }

    if (exchanged.status === "invalid_response") {
      return context.json({ error: "Received an incomplete GitHub App registration response." }, 502);
    }

    if (registration.accountType === "personal" && exchanged.app.owner.type !== "User") {
      return context.json({ error: "GitHub App owner did not match the selected account." }, 502);
    }

    if (
      registration.accountType === "organization"
      && (
        exchanged.app.owner.type !== "Organization"
        || exchanged.app.owner.login.toLowerCase() !== registration.organization.toLowerCase()
      )
    ) {
      return context.json({ error: "GitHub App owner did not match the selected organization." }, 502);
    }

    const saved = saveGitHubApp(database, {
      appId: exchanged.app.id,
      slug: exchanged.app.slug,
      name: exchanged.app.name,
      htmlUrl: exchanged.app.html_url,
      ownerId: exchanged.app.owner.id,
      ownerLogin: exchanged.app.owner.login,
      ownerType: exchanged.app.owner.type,
      webhookUrl: registration.webhookUrl,
      privateKey: exchanged.app.pem,
      webhookSecret: exchanged.app.webhook_secret,
      createdAt: exchanged.app.created_at,
    });

    if (!saved) {
      return context.json({ error: "A GitHub App is already registered for this instance." }, 409);
    }

    return context.redirect("/", 303);
  });
}

async function exchangeManifestCode(code: string, apiBaseUrl: string): Promise<ManifestExchangeResult> {
  const octokit = new Octokit({
    baseUrl: apiBaseUrl,
    request: { signal: AbortSignal.timeout(10_000) },
    retry: { enabled: false },
    throttle: {
      enabled: false,
      onRateLimit: () => false,
      onSecondaryRateLimit: () => false,
    },
    log: {
      debug() {},
      info() {},
      warn() {},
      error() {},
    },
  });

  let data: ConvertedGitHubApp;

  try {
    const response = await octokit.rest.apps.createFromManifest({ code });
    const parsed = convertedGitHubAppSchema.safeParse(response.data);

    if (!parsed.success) {
      return { status: "invalid_response" };
    }

    data = parsed.data;
  } catch {
    return { status: "exchange_failed" };
  }

  return { status: "ok", app: data };
}

function buildWebhookUrl(publicUrl: URL) {
  return new URL("/api/github/webhook", publicUrl).href;
}

function buildGitHubManifestActionUrl(webOrigin: string, state: string, organization: string | null) {
  const path = organization
    ? `/organizations/${encodeURIComponent(organization)}/settings/apps/new`
    : "/settings/apps/new";

  const url = new URL(path, webOrigin);
  url.searchParams.set("state", state);

  return url.href;
}

function isPublicHttpsUrl(url: URL) {
  if (url.protocol !== "https:" || url.username || url.password) {
    return false;
  }

  const host = url.hostname.toLowerCase();

  if (
    host === "localhost"
    || host.endsWith(".localhost")
    || host === "0.0.0.0"
    || host === "[::]"
    || host === "[::1]"
    || host === "::1"
    || host.startsWith("127.")
  ) {
    return false;
  }

  return true;
}

function formatManifestInputError(body: unknown) {
  const accountType = z.object({ accountType: z.string() }).safeParse(body);

  if (accountType.success && accountType.data.accountType === "organization") {
    return "Enter a valid GitHub organization name.";
  }

  return "Choose a personal account or organization.";
}

function digestToken(value: string) {
  return hash("sha256", value, "hex");
}
