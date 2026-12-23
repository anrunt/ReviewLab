import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";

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

export function OpenAISection() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<OpenAIStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const isPending = status?.login.status === "pending";

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      const result = await fetchOpenAIStatus(controller.signal);

      if (!active) {
        return;
      }

      if (result.kind === "unauthorized") {
        await navigate({ to: "/login", replace: true });

        return;
      }

      if (result.kind === "error") {
        setError(result.error);
        setLoading(false);

        return;
      }

      setStatus(result.status);
      setError("");
      setLoading(false);
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [navigate, reloadKey]);

  useEffect(() => {
    if (!isPending) {
      return;
    }

    let active = true;
    let inFlight = false;
    const controller = new AbortController();

    const interval = setInterval(async () => {
      if (inFlight || !active) {
        return;
      }

      inFlight = true;

      try {
        const result = await fetchOpenAIStatus(controller.signal);

        if (!active) {
          return;
        }

        if (result.kind === "unauthorized") {
          await navigate({ to: "/login", replace: true });

          return;
        }

        if (result.kind === "ok") {
          setStatus(result.status);
          setError("");
        }
      } finally {
        inFlight = false;
      }
    }, 1500);

    return () => {
      active = false;
      controller.abort();
      clearInterval(interval);
    };
  }, [isPending, navigate]);

  async function handleStart() {
    setSubmitting(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/openai/login/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(10000),
      });

      if (response.status === 401) {
        await navigate({ to: "/login", replace: true });

        return;
      }

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const parsedError = errorResponseSchema.safeParse(payload);
        setError(parsedError.success ? parsedError.data.error : "Couldn’t start OpenAI sign-in. Please try again.");

        return;
      }

      const parsed = startResponseSchema.safeParse(payload);

      if (!parsed.success || !isHttpsUrl(parsed.data.authorizationUrl)) {
        setError("Received an unexpected sign-in response from the server.");

        return;
      }

      const { authorizationUrl } = parsed.data;
      setStatus(current => ({
        connected: current?.connected ?? false,
        login: { status: "pending", phase: "awaiting_browser", authorizationUrl },
      }));

      const opened = window.open(authorizationUrl, "_blank", "noopener,noreferrer");

      if (!opened) {
        setNotice("Your browser blocked the sign-in window. Use the link below to continue in ChatGPT.");
      }
    } catch {
      setError("Couldn’t reach the server to start OpenAI sign-in. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    setCancelling(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/openai/login/cancel", {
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
        const payload = await response.json().catch(() => null);
        const parsedError = errorResponseSchema.safeParse(payload);
        setError(parsedError.success ? parsedError.data.error : "Couldn’t cancel OpenAI sign-in. Please try again.");

        return;
      }

      const refreshed = await fetchOpenAIStatus();

      if (refreshed.kind === "unauthorized") {
        await navigate({ to: "/login", replace: true });

        return;
      }

      if (refreshed.kind === "ok") {
        setStatus(refreshed.status);
      } else {
        setStatus(current => ({
          connected: current?.connected ?? false,
          login: { status: "cancelled", message: "OpenAI sign-in was cancelled." },
        }));
      }
    } catch {
      setError("Couldn’t reach the server to cancel OpenAI sign-in. Try again.");
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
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
          {error || "Couldn’t check OpenAI connection status."}
        </p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setError("");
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

  const authUrl = login.status === "pending" && login.authorizationUrl && isHttpsUrl(login.authorizationUrl)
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
          {notice && <p className="mt-2 text-sm text-indigo-900">{notice}</p>}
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
              disabled={cancelling}
              onClick={handleCancel}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
            >
              {cancelling ? "Cancelling…" : "Cancel"}
            </button>
          </div>
        </div>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>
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
          disabled={submitting}
          onClick={handleStart}
          className={status.connected
            ? "mt-4 cursor-pointer rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
            : "mt-4 cursor-pointer rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"}
        >
          {submitting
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

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}
