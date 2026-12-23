import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useActionState } from "react";
import { loadStatus } from "../auth-status";

export const Route = createFileRoute("/setup")({
  loader: loadStatus,
  pendingComponent: () => <p>Checking server status…</p>,
  component: SetupPage,
});

function SetupPage() {
  const status = Route.useLoaderData();

  if (!status || status.configured) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">
          {status ? "Setup complete" : "Couldn’t check setup status"}
        </h1>
        <Link className="mt-5 inline-block font-medium text-indigo-700" to="/">Check server status</Link>
      </>
    );
  }

  if (status.setupInProgress) {
    return <Verified />;
  }

  return <CodeForm />;
}

function CodeForm() {
  const router = useRouter();

  const [error, submit, pending] = useActionState(async (_: string, form: FormData) => {
    try {
      const response = await fetch("/api/setup/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: form.get("code") }),
        signal: AbortSignal.timeout(10000),
      });

      if (response.status === 204) {
        await router.invalidate();

        return "";
      }

      if (response.status === 429) {
        return "Too many attempts. Wait a minute before trying again.";
      }

      if (response.status === 410) {
        return "This code has expired or was already used. Restart Review Lab to get a new code.";
      }

      if (response.status === 400) {
        return "Incorrect code. Check the code on your server and try again.";
      }
    } catch {
      return "Couldn’t reach the server. Check your connection and try again.";
    }

    return "Couldn’t verify access. Check the server status and the panel address.";
  }, "");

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

function Verified() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Server access verified</h1>
      <p className="mt-2 leading-6 text-slate-600">
        Your setup session lasts 10 minutes in this browser. If it expires, restart Review Lab for a new code.
      </p>
      <Link to="/" className="mt-6 inline-block font-semibold text-indigo-700">View server status</Link>
    </>
  );
}
