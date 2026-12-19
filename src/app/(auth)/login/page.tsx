"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { login, type Role } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your phone or email."),
  password: z.string().min(1, "Enter your password."),
});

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
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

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

    router.replace(
      result.data.user.mustChangePassword
        ? "/change-password"
        : getLandingRoute(result.data.user.role)
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            FirstGear Driving School
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            Sign in to Clutch
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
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
          <Input
            autoComplete="current-password"
            error={fieldErrors.password}
            label="Password"
            name="password"
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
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
