import { createRootRoute, Outlet } from "@tanstack/react-router";
import mark from "../mark.svg";

export const Route = createRootRoute({ component: Root });

function Root() {
  return (
    <main className="grid min-h-dvh grid-cols-[minmax(0,28rem)] place-content-center px-5 py-10">
      <div className="mb-6 flex items-center justify-center gap-2.5 text-xl font-bold tracking-tight">
        <img src={mark} alt="" className="size-8" />
        Review Lab
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9" aria-live="polite">
        <Outlet />
      </section>
    </main>
  );
}
