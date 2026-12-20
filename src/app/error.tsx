"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function GlobalErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12 sm:px-6">
      <div className="w-full max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 shadow-[0_12px_40px_rgba(17,17,17,0.05)]">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-baseline font-sans text-lg font-extrabold tracking-tight">
            <span className="text-[#111111]">CLU</span>
            <span className="text-[#E45732]">TCH</span>
          </span>
          <span className="border-l border-[#E5E7EB] pl-2.5 text-xs font-semibold text-[#E45732]">
            Unexpected error
          </span>
        </div>

        <h1 className="mt-6 text-2xl font-bold tracking-tight text-[#111111]">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
          We ran into an unexpected problem loading this page. You can try again or return to
          your workspace.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <Button className="h-11 w-full rounded-xl" onClick={reset} type="button">
            Try again
          </Button>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#F8F9FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] focus-visible:ring-offset-1"
              href="/dashboard"
            >
              Go to dashboard
            </Link>
            <Link
              className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#F8F9FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] focus-visible:ring-offset-1"
              href="/login"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
