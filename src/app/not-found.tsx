import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { Header } from "@/components/layout/Header";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <Header />

      <main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <section className="w-full rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="inline-flex rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-slate-700 uppercase">
                HTTP 404
              </span>
              <h1 className="mt-2 text-lg font-semibold text-slate-950">
                404 — Concept Not Found
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                The requested route does not match any prerequisite graph or
                teaching session in TeachBack.
              </p>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Return to TeachBack Workspace</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
