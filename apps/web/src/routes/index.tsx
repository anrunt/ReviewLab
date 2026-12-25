import { createFileRoute, redirect, useRouter, useRouterState } from "@tanstack/react-router";
import { useActionState } from "react";
import { loadConfiguredStatus } from "../auth-status";
import { GitHubAppSection } from "../github-app";
import { OpenAISection } from "../openai";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const status = await loadConfiguredStatus();

    if (status && !status.authenticated) {
      throw redirect({ to: "/login", replace: true });
    }

    return { status };
  },
  pendingComponent: () => <p>Checking server status…</p>,
  component: PanelPage,
});

function PanelPage() {
  const { status } = Route.useRouteContext();

  if (!status?.authenticated) {
    return <StatusUnavailable />;
  }

  return (
    <>
      <AdministratorPanel />
      <OpenAISection />
      <GitHubAppSection />
    </>
  );
}

function AdministratorPanel() {
  const navigate = Route.useNavigate();

  const [error, logout, pending] = useActionState(async () => {
    try {
      const response = await fetch("/api/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(10000),
      });

      if (response.status === 204 || response.status === 401) {
        await navigate({ to: "/login", replace: true });

        return "";
      }

      return "Couldn’t log out. Please try again.";
    } catch {
      return "Couldn’t confirm logout. Check your connection and try again.";
    }
  }, "");

  return (
    <>
      <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
        <span className="size-2 rounded-full bg-emerald-500" />
        Server connected
      </p>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Administrator panel</h1>
      <p className="mt-2 leading-6 text-slate-600">You’re signed in as the administrator of this Review Lab instance.</p>
      <form action={logout}>
        <p role="alert" className="mt-3 text-sm text-red-700 empty:hidden">{error}</p>
        <button
          type="submit"
          disabled={pending}
          className="mt-6 cursor-pointer rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "Logging out…" : "Log out"}
        </button>
      </form>
    </>
  );
}

function StatusUnavailable() {
  const router = useRouter();
  const checking = useRouterState({ select: state => state.isLoading });

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Couldn’t check server status</h1>
      <p className="mt-2 leading-6 text-slate-600">Check that the Review Lab server is running and try again.</p>
      <button
        type="button"
        className="mt-5 cursor-pointer py-2.5 text-sm font-semibold text-indigo-700 hover:text-indigo-900 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
        disabled={checking}
        onClick={() => router.invalidate()}
      >
        {checking ? "Checking…" : "Check again"}
      </button>
    </>
  );
}
