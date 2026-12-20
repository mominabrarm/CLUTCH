"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { changePassword, getAuthMe, getPublicSchoolProfile, type Role } from "@/lib/api-client";
import { passwordSchema } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PasswordInput } from "@/components/ui/password-input";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: passwordSchema,
});

function getLandingRoute(role: Role): string {
  if (role === "OWNER") return "/dashboard";
  if (role === "STAFF") return "/learners";
  if (role === "INSTRUCTOR") return "/today";
  return "/my-lessons";
}

export default function ChangePasswordPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
  }>({});
  const [error, setError] = useState<string | null>(null);
  const [schoolName, setSchoolName] = useState("FirstGear Driving School");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadSchool() {
      const result = await getPublicSchoolProfile();
      if (isMounted && "data" in result) {
        setSchoolName(result.data.name);
      }
    }
    loadSchool();
    return () => {
      isMounted = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    const parsed = changePasswordSchema.safeParse({ currentPassword, newPassword });
    if (!parsed.success) {
      const nextErrors: { currentPassword?: string; newPassword?: string } = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "currentPassword") nextErrors.currentPassword = issue.message;
        if (issue.path[0] === "newPassword") nextErrors.newPassword = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsLoading(true);
    const result = await changePassword(parsed.data);
    setIsLoading(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }

    const session = await getAuthMe();
    router.replace("error" in session ? "/login" : getLandingRoute(session.data.role));
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8F9FB] px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#E45732]">{schoolName}</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#111111]">
          Change password
        </h1>
        <p className="mt-1.5 text-sm text-[#4B5563]">
          Set a new password before continuing to Clutch.
        </p>

        {error ? (
          <div className="mt-5">
            <ErrorBanner
              message={error}
              onDismiss={() => setError(null)}
              title="Password not changed"
            />
          </div>
        ) : null}

        <form className="mt-6 space-y-4" noValidate onSubmit={handleSubmit}>
          <PasswordInput
            autoComplete="current-password"
            error={fieldErrors.currentPassword}
            label="Current password"
            name="currentPassword"
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
            value={currentPassword}
          />
          <PasswordInput
            autoComplete="new-password"
            error={fieldErrors.newPassword}
            hint="At least 8 characters with a letter and a number."
            label="New password"
            name="newPassword"
            onChange={(event) => setNewPassword(event.target.value)}
            required
            value={newPassword}
          />
          <div className="flex justify-end pt-2">
            <Button className="w-full sm:w-auto" isLoading={isLoading} type="submit">
              Save password
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
