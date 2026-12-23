import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useActionState } from "react";
import { loadStatus } from "../auth-status";

let linkCode: string | null = null;

export const Route = createFileRoute("/setup")({
  beforeLoad: ({ location, preload }) => {
    if (!preload && location.hash) {
      linkCode = new URLSearchParams(location.hash).get("code");
      throw redirect({ to: "/setup", replace: true });
    }
  },
  loader: async () => {
    const code = linkCode;
    linkCode = null;

    const error = code ? await verifySetupCode(code) : "";
    const status = await loadStatus();

    if (status?.configured) {
      throw redirect({ to: "/", replace: true });
    }

    if (status?.setupInProgress) {
      throw redirect({ to: "/setup/password", replace: true });
    }

    return { status, error };
  },
  pendingComponent: () => <p>Checking server status…</p>,
  component: SetupPage,
});

function SetupPage() {
  const { status, error } = Route.useLoaderData();
  const updatedAt = Route.useMatch({ select: match => match.updatedAt });

  if (!status) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Couldn’t check setup status</h1>
        <Link className="mt-5 inline-block font-medium text-indigo-700" to="/">Check server status</Link>
      </>
    );
  }

  return <CodeForm key={updatedAt} initialError={error} />;
}

function CodeForm({ initialError }: { initialError: string }) {
  const navigate = Route.useNavigate();

  const [error, submit, pending] = useActionState(async (_: string, form: FormData) => {
    const message = await verifySetupCode(String(form.get("code")));

    if (!message) {
      await navigate({ to: "/setup/password", replace: true });
    }

    return message;
  }, initialError);

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Verify server access</h1>
      <p className="mt-2 leading-6 text-slate-600">
        Enter the code from your server terminal or the <code>setup-code</code> file in the data directory.
      </p>
      <form className="mt-6" action={submit}>
        <label className="text-sm font-semibold" htmlFor="code">Setup code</label>
        <input
          id="code"
          name="code"
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="XXXX-XXXX-XXXX-XXXX"
          required
          maxLength={64}
          readOnly={pending}
          aria-describedby="code-hint code-error"
          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3 font-mono text-base uppercase placeholder:text-slate-400 focus:border-indigo-600 focus:outline-2 focus:outline-indigo-600"
        />
        <p id="code-hint" className="mt-2 text-sm text-slate-600">
          Codes expire after 15 minutes. Restart Review Lab to get a new one.
        </p>
        <p role="alert" id="code-error" className="mt-3 text-sm text-red-700 empty:hidden">{error}</p>
        <button
          type="submit"
          disabled={pending}
          className="mt-6 w-full cursor-pointer rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "Verifying…" : "Continue"}
        </button>
      </form>
    </>
  );
}

async function verifySetupCode(code: string) {
  try {
    const response = await fetch("/api/setup/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
      signal: AbortSignal.timeout(10000),
    });

    switch (response.status) {
      case 204:
        return "";
      case 429:
        return "Too many attempts. Wait a minute before trying again.";
      case 410:
        return "This code has expired or was already used. Restart Review Lab to get a new code.";
      case 400:
        return "Incorrect code. Check the code on your server and try again.";
      default:
        return "Couldn’t verify access. Check the server status and the panel address.";
    }
  } catch {
    return "Couldn’t reach the server. Check your connection and try again.";
  }
}
