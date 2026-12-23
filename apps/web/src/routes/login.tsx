import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useActionState } from "react";
import { loadConfiguredStatus } from "../auth-status";

export const Route = createFileRoute("/login")({
  loader: async () => {
    const status = await loadConfiguredStatus();

    if (status?.authenticated) {
      throw redirect({ to: "/", replace: true });
    }

    return status;
  },
  pendingComponent: () => <p>Checking server status…</p>,
  component: LoginPage,
});

function LoginPage() {
  const status = Route.useLoaderData();
  const navigate = Route.useNavigate();

  const [error, submit, pending] = useActionState(async (_: string, form: FormData) => {
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: form.get("password") }),
        signal: AbortSignal.timeout(10000),
      });

      switch (response.status) {
        case 204:
          await navigate({ to: "/", replace: true });

          return "";
        case 401:
          return "Incorrect password. Try again.";
        case 429:
          return "Too many attempts. Wait a minute before trying again.";
        case 413:
          return "This password is too long.";
        default:
          return "Couldn’t sign in. Check the server status and try again.";
      }
    } catch {
      return "Couldn’t reach the server. Check your connection and try again.";
    }
  }, "");

  if (!status) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Couldn’t check server status</h1>
        <Link className="mt-5 inline-block font-medium text-indigo-700" to="/">Check server status</Link>
      </>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-2 leading-6 text-slate-600">Enter your administrator password to open Review Lab.</p>
      <form className="mt-6" action={submit}>
        <label className="text-sm font-semibold" htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          readOnly={pending}
          aria-describedby="password-error"
          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3 focus:border-indigo-600 focus:outline-2 focus:outline-indigo-600"
        />
        <p role="alert" id="password-error" className="mt-3 text-sm text-red-700 empty:hidden">{error}</p>
        <button
          type="submit"
          disabled={pending}
          className="mt-6 w-full cursor-pointer rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </>
  );
}
