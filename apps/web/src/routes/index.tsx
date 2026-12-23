import { createFileRoute, Link, useRouter, useRouterState } from "@tanstack/react-router";
import { loadStatus } from "../auth-status";

export const Route = createFileRoute("/")({
  loader: loadStatus,
  pendingComponent: () => <p>Checking server status…</p>,
  component: StatusPage,
});

function StatusPage() {
  const status = Route.useLoaderData();
  const router = useRouter();
  const checking = useRouterState({ select: state => state.isLoading });

  const message = status?.authenticated
    ? { title: "Administrator panel", description: "You’re signed in as the administrator of this Review Lab instance." }
    : setupMessage(status?.configured, status?.setupInProgress);

  return (
    <>
      {status ? (
        <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
          <span className="size-2 rounded-full bg-emerald-500" />
          Server connected
        </p>
      ) : (
        <p className="flex items-center gap-2 text-sm font-medium text-red-700">
          <span className="size-2 rounded-full bg-red-500" />
          Status unavailable
        </p>
      )}
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{message.title}</h1>
      <p className="mt-2 text-base leading-6 text-slate-600">{message.description}</p>
      {status && !status.configured && (
        <Link
          to={status.setupInProgress ? "/setup/password" : "/setup"}
          className="mt-7 mr-4 inline-flex rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600"
        >
          {status.setupInProgress ? "Set password" : "Enter setup code"}
        </Link>
      )}
      <button
        type="button"
        className="mt-7 inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-indigo-700 hover:text-indigo-900 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
        disabled={checking}
        onClick={() => router.invalidate()}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 5v6h-6M4 19v-6h6M4.6 9a8 8 0 0 1 13-2.6L20 11M4 13l2.4 4.6A8 8 0 0 0 19.4 15" />
        </svg>
        {checking ? "Checking…" : "Check again"}
      </button>
    </>
  );
}

function setupMessage(configured: boolean | undefined, setupInProgress: boolean | undefined) {
  if (configured === undefined) {
    return {
      title: "Couldn’t check setup status",
      description: "Check that the Review Lab server is running and try again.",
    };
  }

  if (setupInProgress) {
    return {
      title: "Server access verified",
      description: "This browser has a temporary setup session. No administrator account has been created yet.",
    };
  }

  if (configured) {
    return {
      title: "Setup complete",
      description: "This instance already has an administrator account.",
    };
  }

  return {
    title: "Setup required",
    description: "This instance needs an administrator account before you can access the panel.",
  };
}
