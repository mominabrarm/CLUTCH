"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { createUser, getSchoolProfile, type SchoolProfile } from "@/lib/api-client";
import { formatShiftLabel } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordInput } from "@/components/ui/password-input";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Toast } from "@/components/ui/toast";

const userSchema = z.object({
  name: z.string().trim().min(1, "Enter a name."),
  phone: z.string().trim().min(1, "Enter a phone number."),
  email: z.string().optional(),
  role: z.enum(["STAFF", "INSTRUCTOR"]),
  password: z.string().min(6, "Temporary password must be at least 6 characters."),
  gender: z.enum(["FEMALE", "MALE", "OTHER"]).optional(),
  shift: z.enum(["MORNING", "EVENING"]).optional(),
});

function UsersContent() {
  const searchParams = useSearchParams();
  const initialRole = searchParams.get("role") === "INSTRUCTOR" ? "INSTRUCTOR" : "STAFF";

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"STAFF" | "INSTRUCTOR">(initialRole);
  const [password, setPassword] = useState("");
  const [gender, setGender] = useState<"FEMALE" | "MALE" | "OTHER">("FEMALE");
  const [shift, setShift] = useState<"MORNING" | "EVENING">("MORNING");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    phone?: string;
    password?: string;
  }>({});
  const [isLoading, setIsLoading] = useState(false);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    getSchoolProfile().then((result) => {
      if ("data" in result) {
        setSchoolProfile(result.data);
      }
    });
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setFieldErrors({});
    const parsed = userSchema.safeParse({
      name,
      phone,
      email: email.trim() || undefined,
      role,
      password,
      gender: role === "INSTRUCTOR" ? gender : undefined,
      shift: role === "INSTRUCTOR" ? shift : undefined,
    });
    if (!parsed.success) {
      const nextErrors: { name?: string; phone?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "name") nextErrors.name = issue.message;
        if (issue.path[0] === "phone") nextErrors.phone = issue.message;
        if (issue.path[0] === "password") nextErrors.password = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsLoading(true);
    const result = await createUser(parsed.data);
    setIsLoading(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setSuccess(
      `${result.data.name} added as ${result.data.role}. They must change the temporary password at first login.`
    );
    setName("");
    setPhone("");
    setEmail("");
    setPassword("");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        description={
          schoolProfile
            ? `Create office staff and instructor accounts for ${schoolProfile.name}.`
            : "Create office staff and instructor accounts."
        }
        title="Users"
      />
      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}
      <Card>
        <form className="space-y-4" noValidate onSubmit={handleSubmit}>
          <Input
            error={fieldErrors.name}
            label="Name"
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
          <Input
            error={fieldErrors.phone}
            label="Phone"
            onChange={(event) => setPhone(event.target.value)}
            required
            type="tel"
            value={phone}
          />
          <Input
            label="Email (optional)"
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            value={email}
          />
          <Select
            label="Role"
            onChange={(event) => setRole(event.target.value as "STAFF" | "INSTRUCTOR")}
            value={role}
          >
            <option value="STAFF">Office staff</option>
            <option value="INSTRUCTOR">Instructor</option>
          </Select>
          {role === "INSTRUCTOR" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Gender"
                onChange={(event) => setGender(event.target.value as "FEMALE" | "MALE" | "OTHER")}
                value={gender}
              >
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </Select>
              <Select
                label="Shift"
                onChange={(event) => setShift(event.target.value as "MORNING" | "EVENING")}
                value={shift}
              >
                <option value="MORNING">
                  {schoolProfile ? formatShiftLabel("MORNING", schoolProfile) : "Morning"}
                </option>
                <option value="EVENING">
                  {schoolProfile ? formatShiftLabel("EVENING", schoolProfile) : "Evening"}
                </option>
              </Select>
            </div>
          ) : null}
          <PasswordInput
            autoComplete="new-password"
            error={fieldErrors.password}
            label="Temporary password"
            onChange={(event) => setPassword(event.target.value)}
            required
            value={password}
          />
          <div className="flex justify-end pt-2">
            <Button isLoading={isLoading} type="submit">
              Create user
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export default function UsersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-64 items-center justify-center">
          <Spinner label="Loading user form" />
        </div>
      }
    >
      <UsersContent />
    </Suspense>
  );
}
