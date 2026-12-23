import { useEffect, useState, type SubmitEvent } from "react";
import { z } from "zod";

const gitHubAppStatusSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("not_registered"),
    publicHttpsReady: z.boolean(),
    webhookUrl: z.string().nullable(),
  }),
  z.object({
    status: z.literal("needs_installation"),
    app: z.object({
      appId: z.number().int().positive(),
      slug: z.string().min(1),
      name: z.string().min(1),
      htmlUrl: z.url(),
      ownerId: z.number().int().positive(),
      ownerLogin: z.string().min(1),
      ownerType: z.enum(["User", "Organization"]),
      webhookUrl: z.string().min(1),
      createdAt: z.string().min(1),
    }),
  }),
]);

const manifestResponseSchema = z.object({
  actionUrl: z.url(),
  manifest: z.string().min(1),
});

const errorResponseSchema = z.object({
  error: z.string().min(1),
});

type GitHubAppStatus = z.infer<typeof gitHubAppStatusSchema>;

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; data: GitHubAppStatus };

export function GitHubAppSection() {
  const [loadState, setLoadState] = useState<LoadState>({ status: "loading" });
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadStatus() {
      setLoadState({ status: "loading" });

      try {
        const response = await fetch("/api/github-app/status", {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });

        if (response.status === 401) {
          setLoadState({ status: "error", message: "Your session expired. Sign in again to manage the GitHub App." });

          return;
        }

        if (!response.ok) {
          setLoadState({ status: "error", message: "Couldn’t check GitHub App status." });

          return;
        }

        const parsed = gitHubAppStatusSchema.safeParse(await response.json());

        if (!parsed.success) {
          setLoadState({ status: "error", message: "Received an unexpected GitHub App status response." });

          return;
        }

        setLoadState({ status: "loaded", data: parsed.data });
      } catch {
        if (!controller.signal.aborted) {
          setLoadState({ status: "error", message: "Couldn’t reach the server to check GitHub App status." });
        }
      }
    }

    void loadStatus();

    return () => controller.abort();
  }, [reloadCount]);

  function reload() {
    setReloadCount(count => count + 1);
  }

  return (
    <section className="mt-6 border-t border-slate-200 pt-6" aria-labelledby="github-app-heading">
      <h2 id="github-app-heading" className="text-lg font-semibold tracking-tight">GitHub App</h2>
      {loadState.status === "loading" && (
        <p className="mt-2 text-sm text-slate-600">Checking GitHub App status…</p>
      )}
      {loadState.status === "error" && (
        <div className="mt-2">
          <p role="alert" className="text-sm text-red-700">{loadState.message}</p>
          <button
            type="button"
            onClick={reload}
            className="mt-3 cursor-pointer text-sm font-semibold text-indigo-700 hover:text-indigo-900 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600"
          >
            Try again
          </button>
        </div>
      )}
      {loadState.status === "loaded" && loadState.data.status === "not_registered" && (
        <RegistrationForm
          publicHttpsReady={loadState.data.publicHttpsReady}
          webhookUrl={loadState.data.webhookUrl}
          onAlreadyRegistered={reload}
        />
      )}
      {loadState.status === "loaded" && loadState.data.status === "needs_installation" && (
        <NeedsInstallationView app={loadState.data.app} />
      )}
    </section>
  );
}

function RegistrationForm({
  publicHttpsReady,
  webhookUrl,
  onAlreadyRegistered,
}: {
  publicHttpsReady: boolean;
  webhookUrl: string | null;
  onAlreadyRegistered: () => void;
}) {
  const [accountType, setAccountType] = useState<"personal" | "organization">("personal");
  const [organization, setOrganization] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!publicHttpsReady) {
      return;
    }

    const trimmedOrganization = organization.trim();

    if (accountType === "organization" && !trimmedOrganization) {
      setError("Enter a GitHub organization name.");

      return;
    }

    setPending(true);
    setError("");

    try {
      const payload = accountType === "organization"
        ? { accountType: "organization" as const, organization: trimmedOrganization }
        : { accountType: "personal" as const };

      const response = await fetch("/api/github-app/manifest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });

      if (response.status === 409) {
        setPending(false);
        onAlreadyRegistered();

        return;
      }

      if (response.status === 401) {
        setPending(false);
        setError("Your session expired. Sign in again and try once more.");

        return;
      }

      if (!response.ok) {
        const failure = errorResponseSchema.safeParse(await response.json().catch(() => null));
        setPending(false);
        setError(failure.success ? failure.data.error : "Couldn’t start GitHub App registration. Try again.");

        return;
      }

      const parsed = manifestResponseSchema.safeParse(await response.json());

      if (!parsed.success || new URL(parsed.data.actionUrl).origin !== "https://github.com") {
        setPending(false);
        setError("Received an unexpected manifest response from the server.");

        return;
      }

      submitManifestToGitHub(parsed.data.actionUrl, parsed.data.manifest);
    } catch {
      setPending(false);
      setError("Couldn’t reach the server. Check your connection and try again.");
    }
  }

  return (
    <div className="mt-2">
      <p className="text-sm leading-6 text-slate-600">
        Register a private GitHub App for this instance to receive pull request webhooks.
      </p>
      {!publicHttpsReady ? (
        <p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-5 text-amber-900">
          Set a public HTTPS <code>PUBLIC_URL</code> on the server before registering a GitHub App.
        </p>
      ) : (
        <form className="mt-4" onSubmit={submit}>
          {webhookUrl && (
            <p className="text-xs leading-5 text-slate-600">
              Webhook URL: <code className="break-all text-slate-800">{webhookUrl}</code>
            </p>
          )}
          <fieldset className="mt-4 space-y-2" disabled={pending}>
            <legend className="text-sm font-semibold">App owner</legend>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="radio"
                name="accountType"
                value="personal"
                checked={accountType === "personal"}
                onChange={() => {
                  setAccountType("personal");
                  setError("");
                }}
              />
              Personal account
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="radio"
                name="accountType"
                value="organization"
                checked={accountType === "organization"}
                onChange={() => {
                  setAccountType("organization");
                  setError("");
                }}
              />
              Organization
            </label>
          </fieldset>
          {accountType === "organization" && (
            <div className="mt-4">
              <label className="text-sm font-semibold" htmlFor="github-organization">Organization name</label>
              <input
                id="github-organization"
                name="organization"
                type="text"
                value={organization}
                onChange={event => setOrganization(event.target.value)}
                placeholder="acme"
                autoComplete="off"
                spellCheck={false}
                required
                readOnly={pending}
                aria-describedby="github-app-error"
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-indigo-600 focus:outline-2 focus:outline-indigo-600"
              />
            </div>
          )}
          <p role="alert" id="github-app-error" className="mt-3 text-sm text-red-700 empty:hidden">{error}</p>
          <button
            type="submit"
            disabled={pending}
            className="mt-4 w-full cursor-pointer rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
          >
            {pending ? "Preparing registration…" : "Register on GitHub"}
          </button>
        </form>
      )}
    </div>
  );
}

function NeedsInstallationView({
  app,
}: {
  app: Extract<GitHubAppStatus, { status: "needs_installation" }>["app"];
}) {
  return (
    <div className="mt-2">
      <p className="flex items-center gap-2 text-sm font-medium text-amber-800">
        <span className="size-2 rounded-full bg-amber-500" />
        Needs installation
      </p>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Your private GitHub App is registered. No repositories are covered by automatic review until you install it.
      </p>
      <dl className="mt-4 wrap-anywhere space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-slate-600">App</dt>
          <dd className="font-medium text-slate-900">{app.name} ({app.slug})</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-slate-600">Owner</dt>
          <dd className="font-medium text-slate-900">
            {app.ownerLogin} ({app.ownerType === "Organization" ? "Organization" : "Personal account"})
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-slate-600">App ID</dt>
          <dd className="font-mono text-slate-900">{app.appId}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-slate-600">Webhook</dt>
          <dd className="break-all font-mono text-xs text-slate-900">{app.webhookUrl}</dd>
        </div>
      </dl>
    </div>
  );
}

function submitManifestToGitHub(actionUrl: string, manifest: string) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = actionUrl;
  form.style.display = "none";

  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "manifest";
  input.value = manifest;
  form.append(input);

  document.body.append(form);
  form.submit();
  form.remove();
}
