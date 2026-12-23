import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useState, type SubmitEvent } from "react";
import { loadStatus } from "../auth-status";

export const Route = createFileRoute("/setup_/password")({
  loader: async () => {
    const status = await loadStatus();

    if (status?.configured) {
      throw redirect({ to: "/", replace: true });
    }

    if (status && !status.setupInProgress) {
      throw redirect({ to: "/setup", replace: true });
    }

    return status;
  },
  pendingComponent: () => <p>Checking setup session…</p>,
  component: PasswordPage,
});

function PasswordPage() {
  const status = Route.useLoaderData();

  if (!status) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Couldn’t check setup status</h1>
        <Link className="mt-5 inline-block font-medium text-indigo-700" to="/">Check server status</Link>
      </>
    );
  }

  return <PasswordForm />;
}

function PasswordForm() {
  const navigate = Route.useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    const confirmPassword = String(form.get("confirmPassword"));

    if (Array.from(password).length < 15) {
      setError("Use at least 15 characters.");

      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match. Check both fields and try again.");

      return;
    }

    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/setup/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirmPassword }),
        signal: AbortSignal.timeout(10000),
      });

      if (response.status === 204) {
        await navigate({ to: "/", replace: true });
      } else if (response.status === 403) {
        await navigate({ to: "/setup", replace: true });
      } else if (response.status === 413) {
        setError("This password is too long. Try a shorter one.");
      } else {
        setError("Couldn’t set the password. Check the server status and try again.");
      }
    } catch {
      setError("Couldn’t reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  const inputStyle = "mt-2 w-full rounded-lg border border-slate-300 px-3 py-3 focus:border-indigo-600 focus:outline-2 focus:outline-indigo-600";

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Create administrator password</h1>
      <p className="mt-2 leading-6 text-slate-600">
        Set a password to finish setup and sign in to Review Lab.
      </p>
      <form className="mt-6" method="post" onSubmit={submit}>
        <label className="text-sm font-semibold" htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          readOnly={pending}
          aria-describedby="password-hint password-error"
          className={inputStyle}
        />
        <p id="password-hint" className="mt-2 text-sm text-slate-600">Use at least 15 characters.</p>
        <label className="mt-5 block text-sm font-semibold" htmlFor="confirmPassword">Confirm password</label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          readOnly={pending}
          aria-describedby="password-error"
          className={inputStyle}
        />
        <p role="alert" id="password-error" className="mt-3 text-sm text-red-700 empty:hidden">{error}</p>
        <button
          type="submit"
          disabled={pending}
          className="mt-6 w-full cursor-pointer rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "Creating administrator…" : "Create administrator"}
        </button>
      </form>
    </>
  );
}
