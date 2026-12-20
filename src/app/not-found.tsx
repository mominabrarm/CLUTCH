import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12 sm:px-6">
      <div className="w-full max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 shadow-[0_12px_40px_rgba(17,17,17,0.05)]">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-baseline font-sans text-lg font-extrabold tracking-tight">
            <span className="text-[#111111]">CLU</span>
            <span className="text-[#E45732]">TCH</span>
          </span>
          <span className="border-l border-[#E5E7EB] pl-2.5 text-xs font-semibold text-[#E45732]">
            Page not found
          </span>
        </div>

        <h1 className="mt-6 text-2xl font-bold tracking-tight text-[#111111]">
          We couldn&apos;t find that page
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
          The link may have changed, or that record is no longer available.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[#E45732] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#CC4927] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] focus-visible:ring-offset-1"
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
    </main>
  );
}
