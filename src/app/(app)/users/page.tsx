"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { createUser, getSchoolProfile, type SchoolProfile } from "@/lib/api-client";
import { formatEnumLabel } from "@/lib/format";
import {
  mobilePhoneSchema,
  optionalEmailSchema,
  passwordSchema,
  personNameSchema,
  sanitizeMobileInput,
} from "@/lib/validation";
import { getWorkHoursValidationError } from "@/lib/work-hours";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordInput } from "@/components/ui/password-input";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Toast } from "@/components/ui/toast";

const hhmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM format.");

const userSchema = z.object({
  name: personNameSchema,
  phone: mobilePhoneSchema,
  email: optionalEmailSchema,
  role: z.enum(["STAFF", "INSTRUCTOR"]),
  password: passwordSchema,
  gender: z.enum(["FEMALE", "MALE", "OTHER"]).optional(),
  workStart: hhmmSchema.optional(),
  workEnd: hhmmSchema.optional(),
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
  const [workStart, setWorkStart] = useState("06:00");
  const [workEnd, setWorkEnd] = useState("20:00");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    phone?: string;
    email?: string;
    password?: string;
    workStart?: string;
    workEnd?: string;
  }>({});
  const [isLoading, setIsLoading] = useState(false);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    getSchoolProfile().then((result) => {
      if ("data" in result) {
        setSchoolProfile(result.data);
        setWorkStart(result.data.openTime);
        setWorkEnd(result.data.closeTime);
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
      workStart: role === "INSTRUCTOR" ? workStart : undefined,
      workEnd: role === "INSTRUCTOR" ? workEnd : undefined,
    });
    if (!parsed.success) {
      const nextErrors: {
        name?: string;
        phone?: string;
        email?: string;
        password?: string;
        workStart?: string;
        workEnd?: string;
      } = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "name" && !nextErrors.name) nextErrors.name = issue.message;
        if (issue.path[0] === "phone" && !nextErrors.phone) nextErrors.phone = issue.message;
        if (issue.path[0] === "email" && !nextErrors.email) nextErrors.email = issue.message;
        if (issue.path[0] === "password" && !nextErrors.password) {
          nextErrors.password = issue.message;
        }
        if (issue.path[0] === "workStart" && !nextErrors.workStart) {
          nextErrors.workStart = issue.message;
        }
        if (issue.path[0] === "workEnd" && !nextErrors.workEnd) {
          nextErrors.workEnd = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }
    if (parsed.data.role === "INSTRUCTOR" && parsed.data.workStart && parsed.data.workEnd) {
      const hoursError = getWorkHoursValidationError(
        parsed.data.workStart,
        parsed.data.workEnd,
        schoolProfile ?? undefined
      );
      if (hoursError) {
        setFieldErrors({ [hoursError.field]: hoursError.message });
        return;
      }
    }

    setIsLoading(true);
    const result = await createUser(parsed.data);
    setIsLoading(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setSuccess(
      `${result.data.name} added as ${formatEnumLabel(result.data.role)}. They must change the temporary password at first login.`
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
            hint="This number becomes the login"
            inputMode="numeric"
            label="Phone"
            maxLength={10}
            onChange={(event) => setPhone(sanitizeMobileInput(event.target.value))}
            placeholder="10-digit mobile starting with 6–9"
            required
            type="tel"
            value={phone}
          />
          <Input
            error={fieldErrors.email}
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
            <option value="STAFF">Staff</option>
            <option value="INSTRUCTOR">Instructor</option>
          </Select>
          {role === "INSTRUCTOR" ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <Select
                label="Gender"
                onChange={(event) => setGender(event.target.value as "FEMALE" | "MALE" | "OTHER")}
                value={gender}
              >
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </Select>
              <Input
                error={fieldErrors.workStart}
                hint={schoolProfile ? `School opens ${schoolProfile.openTime}` : undefined}
                label="Starts work"
                onChange={(event) => setWorkStart(event.target.value)}
                required
                step={schoolProfile ? schoolProfile.slotStepMinutes * 60 : 900}
                type="time"
                value={workStart}
              />
              <Input
                error={fieldErrors.workEnd}
                hint={schoolProfile ? `School closes ${schoolProfile.closeTime}` : undefined}
                label="Finishes work"
                onChange={(event) => setWorkEnd(event.target.value)}
                required
                step={schoolProfile ? schoolProfile.slotStepMinutes * 60 : 900}
                type="time"
                value={workEnd}
              />
            </div>
          ) : null}
          <PasswordInput
            autoComplete="new-password"
            error={fieldErrors.password}
            hint="At least 8 characters with a letter and a number."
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
