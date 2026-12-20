"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, X } from "lucide-react";
import { z } from "zod";
import { getPublicSchoolProfile, getSetupStatus, login, type Role } from "@/lib/api-client";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";

const PROFILES_STORAGE_KEY = "clutch_remembered_profiles_v2";
const MAX_REMEMBERED_PROFILES = 6;

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your phone or email."),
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

const ROLE_BADGE_VARIANT: Record<Role, BadgeVariant> = {
  OWNER: "primary",
  STAFF: "info",
  INSTRUCTOR: "teal",
  LEARNER: "violet",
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

function getLandingRoute(role: Role): string {
  if (role === "OWNER") return "/dashboard";
  if (role === "STAFF") return "/learners";
  if (role === "INSTRUCTOR") return "/today";
  return "/my-lessons";
}

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [shouldRemember, setShouldRemember] = useState(true);
  const [rememberedProfiles, setRememberedProfiles] = useState<RememberedProfile[]>([]);
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [schoolName, setSchoolName] = useState("FirstGear Driving School");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setRememberedProfiles(readRememberedProfiles());

    let isMounted = true;
    async function loadPublicContext() {
      const [statusResult, schoolResult] = await Promise.all([
        getSetupStatus(),
        getPublicSchoolProfile(),
      ]);
      if (!isMounted) return;
      if ("data" in statusResult && statusResult.data.needsSetup) {
        router.replace("/setup");
        return;
      }
      if ("data" in schoolResult) {
        setSchoolName(schoolResult.data.name);
      }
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
    const result = await login(parsed.data);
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

    router.replace(
      result.data.user.mustChangePassword
        ? "/change-password"
        : getLandingRoute(result.data.user.role)
    );
  }

  const normalizedIdentifier = identifier.trim().toLowerCase();

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{schoolName}</h1>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-primary">
            Powered by Clutch
          </p>
          <p className="mt-2 text-sm text-slate-600">
            Enter your school phone number or email address.
          </p>
        </div>

        {error ? (
          <div className="mb-5">
            <ErrorBanner
              message={error}
              onDismiss={() => setError(null)}
              title="Unable to sign in"
            />
          </div>
        ) : null}

        {rememberedProfiles.length ? (
          <div className="mb-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-600">Remembered profiles</p>
              {rememberedProfiles.length > 1 ? (
                <button
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={handleClearProfiles}
                  type="button"
                >
                  Clear all
                </button>
              ) : null}
            </div>
            <div className="grid gap-2">
              {rememberedProfiles.map((profile) => {
                const isSelected = normalizedIdentifier === profile.identifier.toLowerCase();
                return (
                  <div className="flex items-stretch gap-1.5" key={profile.identifier}>
                    <button
                      aria-pressed={isSelected}
                      className={`flex min-h-11 flex-1 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        isSelected
                          ? "border-primary bg-indigo-50"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                      onClick={() => handlePickProfile(profile)}
                      type="button"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-900">
                          {profile.name}
                        </span>
                        <span className="block truncate text-xs text-slate-600 tabular-nums">
                          {profile.identifier}
                        </span>
                      </span>
                      <Badge variant={ROLE_BADGE_VARIANT[profile.role]}>{profile.role}</Badge>
                    </button>
                    <button
                      aria-label={`Remove ${profile.name}`}
                      className="flex w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      onClick={() => handleRemoveProfile(profile.identifier)}
                      type="button"
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <form className="space-y-4" noValidate onSubmit={handleSubmit}>
          <Input
            autoComplete="username"
            error={fieldErrors.identifier}
            label="Phone or email"
            name="identifier"
            onChange={(event) => setIdentifier(event.target.value)}
            required
            value={identifier}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-800" htmlFor="login-password">
              Password
            </label>
            <div className="relative">
              <input
                aria-describedby={
                  fieldErrors.password
                    ? "login-password-hint login-password-error"
                    : "login-password-hint"
                }
                aria-invalid={Boolean(fieldErrors.password)}
                autoComplete="current-password"
                className={`h-11 w-full rounded-lg border bg-white pl-3 pr-11 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
                  fieldErrors.password ? "border-red-600" : "border-slate-300"
                }`}
                id="login-password"
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                required
                type={isPasswordVisible ? "text" : "password"}
                value={password}
              />
              <button
                aria-label={isPasswordVisible ? "Hide password" : "Show password"}
                aria-pressed={isPasswordVisible}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                onClick={() => setIsPasswordVisible((current) => !current)}
                type="button"
              >
                {isPasswordVisible ? (
                  <EyeOff aria-hidden="true" className="size-4" />
                ) : (
                  <Eye aria-hidden="true" className="size-4" />
                )}
              </button>
            </div>
            <p className="text-xs text-slate-600" id="login-password-hint">
              Seeded demo accounts from README use password Clutch@123
            </p>
            {fieldErrors.password ? (
              <p
                className="text-xs font-medium text-red-700"
                id="login-password-error"
                role="alert"
              >
                {fieldErrors.password}
              </p>
            ) : null}
          </div>
          <label className="flex min-h-9 cursor-pointer items-center gap-2 text-xs text-slate-600">
            <input
              checked={shouldRemember}
              className="size-4 accent-primary"
              onChange={(event) => setShouldRemember(event.target.checked)}
              type="checkbox"
            />
            Remember this profile on this browser
          </label>
          <div className="flex justify-end pt-2">
            <Button className="w-full sm:w-auto" isLoading={isLoading} type="submit">
              Sign in
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
