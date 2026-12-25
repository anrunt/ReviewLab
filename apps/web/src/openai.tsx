import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useEffect, useState } from "react";
import { z } from "zod";

const sshTunnelCommand = "ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:1455:127.0.0.1:1455 <user>@<vps-host>";

const loginViewSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("idle") }),
  z.object({
    status: z.literal("pending"),
    phase: z.enum(["awaiting_browser", "exchanging"]),
    authorizationUrl: z.string().optional(),
  }),
  z.object({ status: z.literal("completed") }),
  z.object({ status: z.literal("cancelled"), message: z.string() }),
  z.object({ status: z.literal("failed"), error: z.string() }),
]);

const openAIStatusSchema = z.object({
  connected: z.boolean(),
  login: loginViewSchema,
});

const startResponseSchema = z.object({
  status: z.literal("pending"),
  authorizationUrl: z.string(),
});

const errorResponseSchema = z.object({
  error: z.string(),
});

type OpenAIStatus = z.infer<typeof openAIStatusSchema>;

type PanelError = {
  message: string;
  unconfirmedLogin?: string;
};

export function OpenAISection() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<OpenAIStatus | null>(null);
  const [action, setAction] = useState<"start" | "cancel" | "complete" | null>(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [error, setError] = useState<PanelError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (action) {
      return;
    }

    const controller = new AbortController();
    let timer: number | undefined;

    async function load() {
      const result = await fetchOpenAIStatus(controller.signal);

      if (controller.signal.aborted) {
        return;
      }

      if (result.kind === "unauthorized") {
        await navigate({ to: "/login", replace: true });

        return;
      }

      if (result.kind === "error") {
        setError({ message: result.error });
        setStatus(null);

        return;
      }

      setStatus(result.status);
      const currentLogin = JSON.stringify(result.status.login);
      setError(previous => {
        if (previous?.unconfirmedLogin && currentLogin !== previous.unconfirmedLogin) {
          return null;
        }

        return previous;
      });

      if (result.status.login.status !== "pending" || result.status.login.phase !== "awaiting_browser") {
        setCallbackUrl("");
      }

      if (result.status.login.status === "pending") {
        timer = window.setTimeout(load, 1500);
      }
    }

    void load();

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [action, navigate, reloadKey]);

  async function changeLogin(operation: "start" | "cancel") {
    setAction(operation);
    setError(null);
    setCallbackUrl("");

    try {
      const response = await fetch(`/api/openai/login/${operation}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(10000),
      });

      if (response.status === 401) {
        await navigate({ to: "/login", replace: true });

        return;
      }

      if (!response.ok) {
        const payload = errorResponseSchema.safeParse(await response.json());
        setError({ message: payload.success ? payload.data.error : "Couldn’t update OpenAI sign-in. Please try again." });

        return;
      }

      if (operation === "start") {
        const { authorizationUrl } = startResponseSchema.parse(await response.json());

        if (isOpenAIUrl(authorizationUrl)) {
          window.open(authorizationUrl, "_blank", "noopener,noreferrer");
        }
      }
    } catch {
      setError({
        message: "Couldn’t confirm the sign-in request. Check the connection status and try again.",
        unconfirmedLogin: status ? JSON.stringify(status.login) : undefined,
      });
    } finally {
      setAction(null);
      setReloadKey(value => value + 1);
    }
  }

  async function completeLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = callbackUrl.trim();

    if (!submitted) {
      setError({ message: "Paste the full http://127.0.0.1:1455/auth/callback URL from this sign-in attempt." });

      return;
    }

    setAction("complete");
    setError(null);
    setCallbackUrl("");

    try {
      const response = await fetch("/api/openai/login/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callbackUrl: submitted }),
        signal: AbortSignal.timeout(10000),
      });

      if (response.status === 401) {
        await navigate({ to: "/login", replace: true });

        return;
      }

      if (!response.ok) {
        const payload = errorResponseSchema.safeParse(await response.json().catch(() => null));
        setError({ message: payload.success ? payload.data.error : "Couldn’t submit the callback URL. Please try again." });
      }
    } catch {
      setError({
        message: "Couldn’t confirm the callback URL submission. Check the connection status and try again.",
        unconfirmedLogin: status ? JSON.stringify(status.login) : undefined,
      });
    } finally {
      setAction(null);
      setReloadKey(value => value + 1);
    }
  }

  if (!status && !error) {
    return (
      <section className="mt-6 border-t border-slate-200 pt-6">
        <h2 className="text-lg font-semibold tracking-tight">OpenAI</h2>
        <p className="mt-2 text-sm text-slate-600">Checking OpenAI connection…</p>
      </section>
    );
  }

  if (!status) {
    return (
      <section className="mt-6 border-t border-slate-200 pt-6">
        <h2 className="text-lg font-semibold tracking-tight">OpenAI</h2>
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error?.message ?? "Couldn’t check OpenAI connection status."}
        </p>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setReloadKey(value => value + 1);
          }}
          className="mt-4 cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600"
        >
          Check again
        </button>
      </section>
    );
  }

  const login = status.login;

  const authUrl = login.status === "pending" && login.authorizationUrl && isOpenAIUrl(login.authorizationUrl)
    ? login.authorizationUrl
    : undefined;

  return (
    <section className="mt-6 border-t border-slate-200 pt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">OpenAI</h2>
        {status.connected ? (
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
            <span className="size-2 rounded-full bg-emerald-500" />
            Connected
          </p>
        ) : (
          <p className="flex items-center gap-2 text-sm font-medium text-slate-600">
            <span className="size-2 rounded-full bg-slate-400" />
            Not connected
          </p>
        )}
      </div>

      <p className="mt-2 text-sm leading-6 text-slate-600">
        {status.connected
          ? "ChatGPT OAuth is connected for automated reviews."
          : "Connect your ChatGPT account to run reviews with OpenAI."}
      </p>

      {login.status === "pending" && (
        <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
          <p className="text-sm font-medium text-indigo-950">
            {login.phase === "exchanging"
              ? "Completing OpenAI sign-in…"
              : "Waiting for ChatGPT sign-in in your browser…"}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {authUrl && (
              <a
                href={authUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600"
              >
                Open ChatGPT sign-in
              </a>
            )}
            <button
              type="button"
              disabled={action !== null}
              onClick={() => changeLogin("cancel")}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
            >
              {action === "cancel" ? "Cancelling…" : "Cancel"}
            </button>
          </div>

          {login.phase === "awaiting_browser" && (
            <div className="mt-4 border-t border-indigo-200/80 pt-4">
              <p className="text-xs leading-5 text-slate-700">
                On a remote server, your browser will show a connection error on{" "}
                <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[11px] text-slate-900">127.0.0.1:1455</code>{" "}
                after you approve access in ChatGPT. Copy the full URL from the address bar and paste it below.
              </p>

              <form onSubmit={completeLogin} className="mt-3 space-y-2.5">
                <label htmlFor="openai-callback-url" className="block text-xs font-semibold text-slate-800">
                  Callback URL
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="openai-callback-url"
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    disabled={action !== null}
                    value={callbackUrl}
                    onChange={event => setCallbackUrl(event.target.value)}
                    placeholder="http://127.0.0.1:1455/auth/callback?..."
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={action !== null || callbackUrl.trim().length === 0}
                    className="cursor-pointer rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {action === "complete" ? "Completing…" : "Complete sign-in"}
                  </button>
                </div>
              </form>

              <details className="mt-3 text-xs text-slate-700">
                <summary className="cursor-pointer font-medium text-indigo-900 hover:underline">
                  Optional: automatic redirect with a one-time SSH tunnel
                </summary>
                <p className="mt-2 leading-5">
                  Run this on your computer before approving in ChatGPT to forward the callback automatically, then stop it once connected:
                </p>
                <pre className="mt-1.5 overflow-x-auto rounded-lg bg-slate-900 p-2.5 font-mono text-[11px] text-slate-100">
                  <code>{sshTunnelCommand}</code>
                </pre>
              </details>
            </div>
          )}
        </div>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">{error.message}</p>
      ) : login.status === "completed" && status.connected ? (
        <p className="mt-3 text-sm font-medium text-emerald-700">OpenAI account connected.</p>
      ) : login.status === "cancelled" ? (
        <p className="mt-3 text-sm text-slate-600">{login.message}</p>
      ) : login.status === "failed" ? (
        <p role="alert" className="mt-3 text-sm text-red-700">{login.error}</p>
      ) : null}

      {login.status !== "pending" && (
        <button
          type="button"
          disabled={action !== null}
          onClick={() => changeLogin("start")}
          className={status.connected
            ? "mt-4 cursor-pointer rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
            : "mt-4 cursor-pointer rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"}
        >
          {action === "start"
            ? "Starting sign-in…"
            : status.connected
              ? "Reconnect OpenAI"
              : "Connect OpenAI"}
        </button>
      )}
    </section>
  );
}

async function fetchOpenAIStatus(signal?: AbortSignal): Promise<
  | { kind: "ok"; status: OpenAIStatus }
  | { kind: "unauthorized" }
  | { kind: "error"; error: string }
> {
  try {
    const requestSignal = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
      : AbortSignal.timeout(10000);

    const response = await fetch("/api/openai/status", { signal: requestSignal });

    if (response.status === 401) {
      return { kind: "unauthorized" };
    }

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      const parsedError = errorResponseSchema.safeParse(payload);

      return {
        kind: "error",
        error: parsedError.success ? parsedError.data.error : "Couldn’t check OpenAI connection status.",
      };
    }

    const parsed = openAIStatusSchema.safeParse(payload);

    if (!parsed.success) {
      return { kind: "error", error: "Received an unexpected OpenAI status response." };
    }

    return { kind: "ok", status: parsed.data };
  } catch {
    return { kind: "error", error: "Couldn’t reach the server to check OpenAI status." };
  }
}

function isOpenAIUrl(value: string): boolean {
  try {
    return new URL(value).origin === "https://auth.openai.com";
  } catch {
    return false;
  }
}
