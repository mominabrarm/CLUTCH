"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { z } from "zod";
import {
  getAuthMe,
  getPublicSchoolProfile,
  getSetupStatus,
  login,
  logout,
  type AuthSession,
  type Role,
} from "@/lib/api-client";
import { getLandingRoute, resolveSafeNextPath } from "@/lib/auth/redirect";
import { formatEnumLabel } from "@/lib/format";
import { loginIdentifierSchema } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Spinner } from "@/components/ui/spinner";

const PROFILES_STORAGE_KEY = "clutch_remembered_profiles_v2";
const MAX_REMEMBERED_PROFILES = 6;

const loginSchema = z.object({
  identifier: loginIdentifierSchema,
  password: z.string().min(1, "Enter your password."),
});

const rememberedProfileSchema = z.object({
  identifier: z.string().min(1),
  name: z.string().min(1),
  role: z.enum(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]),
});

const rememberedProfilesListSchema = z.array(rememberedProfileSchema);

type RememberedProfile = z.infer<typeof rememberedProfileSchema>;

const DEFAULT_DEMO_PROFILES: RememberedProfile[] = [
  { identifier: "9820000001", name: "Rajiv Chitale", role: "OWNER" },
  { identifier: "9820000002", name: "Sneha Pawar", role: "STAFF" },
  { identifier: "9820000101", name: "Meera Deshmukh", role: "INSTRUCTOR" },
  { identifier: "9820000201", name: "Aarav Mehta", role: "LEARNER" },
];

const ROLE_PILL_CLASSES: Record<Role, string> = {
  OWNER: "border-[#F6CFC3] bg-[#FDF2EE] text-[#E45732]",
  STAFF: "border-[#E5E7EB] bg-[#F8F9FB] text-[#4B5563]",
  INSTRUCTOR: "border-emerald-200 bg-emerald-50 text-emerald-700",
  LEARNER: "border-[#E5E7EB] bg-[#F8F9FB] text-[#4B5563]",
};

const ROLE_HOME_LABELS: Record<Role, string> = {
  OWNER: "Go to dashboard",
  STAFF: "Go to learners",
  INSTRUCTOR: "Go to today's schedule",
  LEARNER: "Go to my lessons",
};

function readRememberedProfiles(): RememberedProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PROFILES_STORAGE_KEY);
    if (raw === null) return DEFAULT_DEMO_PROFILES;
    const parsed = rememberedProfilesListSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_DEMO_PROFILES;
  } catch {
    return DEFAULT_DEMO_PROFILES;
  }
}

function writeRememberedProfiles(profiles: RememberedProfile[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PROFILES_STORAGE_KEY,
      JSON.stringify(profiles.slice(0, MAX_REMEMBERED_PROFILES))
    );
  } catch {
    return;
  }
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reasonParam = searchParams.get("reason");
  const nextParam = searchParams.get("next");
  const isTimedOut = reasonParam === "timeout";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [shouldRemember, setShouldRemember] = useState(true);
  const [rememberedProfiles, setRememberedProfiles] = useState<RememberedProfile[]>([]);
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [schoolName, setSchoolName] = useState("FirstGear Driving School");
  const [activeSession, setActiveSession] = useState<AuthSession | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeoutDismissed, setTimeoutDismissed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setRememberedProfiles(readRememberedProfiles());

    let isMounted = true;
    async function loadPublicContext() {
      const [statusResult, schoolResult, meResult] = await Promise.all([
        getSetupStatus(),
        getPublicSchoolProfile(),
        getAuthMe(),
      ]);
      if (!isMounted) return;
      if ("data" in statusResult && statusResult.data.needsSetup) {
        router.replace("/setup");
        return;
      }
      if ("data" in schoolResult) {
        setSchoolName(schoolResult.data.name);
      }
      if ("data" in meResult) {
        setActiveSession(meResult.data);
      } else {
        setActiveSession(null);
      }
      setIsCheckingSession(false);
    }
    loadPublicContext();
    return () => {
      isMounted = false;
    };
  }, [router]);

  function handlePickProfile(profile: RememberedProfile) {
    setIdentifier(profile.identifier);
    setFieldErrors({});
    setError(null);
    document.getElementById("login-password")?.focus();
  }

  function handleRemoveProfile(targetIdentifier: string) {
    const next = rememberedProfiles.filter(
      (profile) => profile.identifier.toLowerCase() !== targetIdentifier.toLowerCase()
    );
    setRememberedProfiles(next);
    writeRememberedProfiles(next);
  }

  function handleClearProfiles() {
    setRememberedProfiles([]);
    writeRememberedProfiles([]);
  }

  async function handleSwitchAccount() {
    setIsSwitchingAccount(true);
    setError(null);
    setFieldErrors({});
    setIdentifier("");
    setPassword("");
    await logout();
    setActiveSession(null);
    setIsSwitchingAccount(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      const nextErrors: { identifier?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "identifier") nextErrors.identifier = issue.message;
        if (issue.path[0] === "password") nextErrors.password = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsLoading(true);
    const result = await login({
      identifier: parsed.data.identifier,
      password: parsed.data.password,
      rememberMe: shouldRemember,
    });
    setIsLoading(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }

    if (shouldRemember) {
      const entry: RememberedProfile = {
        identifier: parsed.data.identifier,
        name: result.data.user.name,
        role: result.data.user.role,
      };
      const filtered = rememberedProfiles.filter(
        (profile) => profile.identifier.toLowerCase() !== entry.identifier.toLowerCase()
      );
      const next = [entry, ...filtered].slice(0, MAX_REMEMBERED_PROFILES);
      setRememberedProfiles(next);
      writeRememberedProfiles(next);
    }

    if (result.data.user.mustChangePassword) {
      router.replace("/change-password");
      return;
    }

    const landingRoute = getLandingRoute(result.data.user.role);
    router.replace(resolveSafeNextPath(nextParam, landingRoute));
  }

  if (isCheckingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <Spinner label="Checking sign-in status" />
      </main>
    );
  }

  if (activeSession) {
    const targetHref = activeSession.mustChangePassword
      ? "/change-password"
      : resolveSafeNextPath(nextParam, getLandingRoute(activeSession.role));

    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 shadow-[0_12px_40px_rgba(17,17,17,0.05)]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-baseline font-sans text-lg font-extrabold tracking-tight">
              <span className="text-[#111111]">CLU</span>
              <span className="text-[#E45732]">TCH</span>
            </span>
            <span className="truncate border-l border-[#E5E7EB] pl-2.5 text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
              {schoolName}
            </span>
          </div>

          <h1 className="mt-6 text-2xl font-bold tracking-tight text-[#111111]">
            Continue as {activeSession.name} ({formatEnumLabel(activeSession.role)})
          </h1>
          <p className="mt-2 text-sm text-[#4B5563]">
            {activeSession.mustChangePassword
              ? "Change your temporary password before continuing."
              : "You already have an active session on this browser."}
          </p>

          <div className="mt-6 flex flex-col gap-3">
            <Link
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#E45732] px-4 text-sm font-semibold text-white transition-all hover:bg-[#CC4927] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] focus-visible:ring-offset-1"
              href={targetHref}
            >
              {activeSession.mustChangePassword
                ? "Change password"
                : ROLE_HOME_LABELS[activeSession.role]}
            </Link>
            <Button
              className="h-11 w-full rounded-xl"
              isLoading={isSwitchingAccount}
              onClick={handleSwitchAccount}
              type="button"
              variant="secondary"
            >
              Sign in as someone else
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const normalizedIdentifier = identifier.trim().toLowerCase();
  const skipHeroSpacer = isTimedOut || Boolean(nextParam);

  return (
    <main className="w-full">
      {!skipHeroSpacer ? (
        <section className="relative flex min-h-screen flex-col items-center justify-between px-6 py-12 sm:px-10 sm:py-16">
          <div aria-hidden="true" className="h-6" />

          <div className="mx-auto flex w-full max-w-5xl flex-col items-start">
            <p className="clutch-hero-in text-xs font-semibold uppercase tracking-[0.2em] text-[#4B5563]">
              {schoolName.toUpperCase()} · OPERATIONS ERP
            </p>

            <h1
              className="clutch-hero-in font-display clutch-hero-wordmark mt-5 uppercase"
              style={{ animationDelay: "80ms" }}
            >
              <span className="text-[#111111]">CLU</span>
              <span className="text-[#E45732]">TCH</span>
            </h1>

            <div
              className="clutch-splash-rule mt-6 h-0.5 w-24 bg-[#E45732]"
              style={{ animationDelay: "160ms", width: "6rem", marginTop: "1.5rem" }}
            />

            <p
              className="clutch-hero-in mt-6 max-w-[520px] text-[17px] leading-relaxed text-[#4B5563] sm:text-[19px]"
              style={{ animationDelay: "220ms" }}
            >
              One calm command center for fleet readiness, instructor schedules, learner progress,
              and billing — built for driving schools that run on time.
            </p>
          </div>

          <div className="clutch-hero-in pt-8" style={{ animationDelay: "320ms" }}>
            <button
              className="clutch-float inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#111111] shadow-sm transition-colors hover:border-[#E45732] hover:text-[#E45732] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
              onClick={() =>
                document.getElementById("login-section")?.scrollIntoView({ behavior: "smooth" })
              }
              type="button"
            >
              <span>Scroll to sign in</span>
              <span aria-hidden="true">↓</span>
            </button>
          </div>
        </section>
      ) : null}

      <section
        className="flex min-h-screen items-center justify-center px-4 py-16 sm:px-6"
        id="login-section"
      >
        <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white shadow-[0_12px_40px_rgba(17,17,17,0.05)] md:grid-cols-12">
          <div className="flex flex-col justify-between border-b border-[#E5E7EB] bg-[#F9F9F8] p-8 md:col-span-5 md:border-b-0 md:border-r">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-baseline font-sans text-lg font-extrabold tracking-tight">
                  <span className="text-[#111111]">CLU</span>
                  <span className="text-[#E45732]">TCH</span>
                </span>
                <span className="truncate border-l border-[#E5E7EB] pl-2.5 text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                  {schoolName}
                </span>
              </div>

              <div className="mt-6 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[#111111]">
                  Quick sign in
                </h2>
                {rememberedProfiles.length > 1 ? (
                  <button
                    className="text-xs font-medium text-[#4B5563] transition-colors hover:text-[#111111] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
                    onClick={handleClearProfiles}
                    type="button"
                  >
                    Clear all
                  </button>
                ) : null}
              </div>

              {rememberedProfiles.length ? (
                <div className="mt-3 grid gap-2.5">
                  {rememberedProfiles.map((profile) => {
                    const isSelected = normalizedIdentifier === profile.identifier.toLowerCase();
                    return (
                      <div className="group relative flex items-stretch" key={profile.identifier}>
                        <button
                          aria-pressed={isSelected}
                          className={`flex min-h-12 flex-1 items-center justify-between gap-3 rounded-xl border px-4 py-3 pr-10 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] ${
                            isSelected
                              ? "border-[#E45732] bg-[#FDF2EE]/40"
                              : "border-[#E5E7EB] bg-white hover:border-[#E45732]/60 hover:bg-[#FDF2EE]/30"
                          }`}
                          onClick={() => handlePickProfile(profile)}
                          type="button"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-[#111111]">
                              {profile.name}
                            </span>
                            <span className="block truncate font-mono text-xs text-[#4B5563] tabular-nums">
                              {profile.identifier}
                            </span>
                          </span>
                          <span
                            className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ROLE_PILL_CLASSES[profile.role]}`}
                          >
                            {formatEnumLabel(profile.role)}
                          </span>
                        </button>
                        <button
                          aria-label={`Remove ${profile.name}`}
                          className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#4B5563] opacity-40 transition-opacity hover:bg-[#F3F4F6] hover:text-[#111111] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] group-hover:opacity-100"
                          onClick={() => handleRemoveProfile(profile.identifier)}
                          type="button"
                        >
                          <X aria-hidden="true" className="size-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-xs leading-relaxed text-[#4B5563]">
                  No remembered profiles on this browser yet. Sign in to save one for quick access.
                </p>
              )}
            </div>

            <p className="mt-6 text-xs uppercase tracking-wider text-[#4B5563]">
              {schoolName} · Operations ERP
            </p>
          </div>

          <div className="bg-white p-8 md:col-span-7 md:p-10">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-[#111111]">Sign in</h2>
              <p className="mt-1 text-sm text-[#4B5563]">
                Enter your school phone number or email address.
              </p>
            </div>

            {isTimedOut && !timeoutDismissed ? (
              <div className="mb-5">
                <ErrorBanner
                  message="You were signed out after 2 hours of inactivity."
                  onDismiss={() => setTimeoutDismissed(true)}
                  title="Session timed out"
                  tone="warning"
                />
              </div>
            ) : null}

            {error ? (
              <div className="mb-5">
                <ErrorBanner
                  message={error}
                  onDismiss={() => setError(null)}
                  title="Unable to sign in"
                />
              </div>
            ) : null}

            <form className="space-y-4" noValidate onSubmit={handleSubmit}>
              <Input
                autoComplete="username"
                className="h-11 rounded-xl border-[#E5E7EB] bg-[#FAFAFA] transition-all focus-visible:border-[#E45732] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#E45732]/15"
                error={fieldErrors.identifier}
                label="Phone or email"
                name="identifier"
                onChange={(event) => setIdentifier(event.target.value)}
                required
                value={identifier}
              />

              <PasswordInput
                autoComplete="current-password"
                className="h-11 rounded-xl border-[#E5E7EB] bg-[#FAFAFA] transition-all focus-visible:border-[#E45732] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#E45732]/15"
                error={fieldErrors.password}
                hint="Demo accounts use password Clutch@123"
                id="login-password"
                label="Password"
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                required
                value={password}
              />

              <label className="flex min-h-9 cursor-pointer items-center gap-2 text-xs text-[#4B5563]">
                <input
                  checked={shouldRemember}
                  className="size-4 accent-[#E45732]"
                  onChange={(event) => setShouldRemember(event.target.checked)}
                  type="checkbox"
                />
                Remember this profile on this browser
              </label>

              <div className="flex flex-col gap-3 pt-2">
                <Button
                  className="h-11 w-full rounded-xl bg-[#E45732] font-semibold text-white transition-all hover:bg-[#CC4927] active:scale-[0.99]"
                  isLoading={isLoading}
                  type="submit"
                >
                  Sign in
                </Button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center px-4">
          <Spinner label="Loading sign in" />
        </main>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
