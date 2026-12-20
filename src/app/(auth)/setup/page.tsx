"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { getSetupStatus, setupSchool } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Spinner } from "@/components/ui/spinner";

const setupFormSchema = z.object({
  schoolName: z.string().trim().min(1, "Enter your driving school name.").max(120),
  schoolAddress: z.string().trim().min(1, "Enter the school address.").max(300),
  schoolPhone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{10,20}$/, "Enter a valid school phone number."),
  gstin: z.string().trim().max(20).optional(),
  name: z.string().trim().min(1, "Enter the owner name.").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{10,20}$/, "Enter a valid phone number."),
  email: z
    .string()
    .trim()
    .refine((value) => value === "" || z.string().email().safeParse(value).success, {
      message: "Enter a valid email address.",
    }),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be at most 128 characters."),
});

type FieldErrors = Partial<Record<keyof z.infer<typeof setupFormSchema>, string>>;

export default function SetupPage() {
  const router = useRouter();
  const [isChecking, setIsChecking] = useState(true);
  const [schoolName, setSchoolName] = useState("");
  const [schoolAddress, setSchoolAddress] = useState("");
  const [schoolPhone, setSchoolPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function checkStatus() {
      const result = await getSetupStatus();
      if (!isMounted) return;
      if ("data" in result && !result.data.needsSetup) {
        router.replace("/login");
        return;
      }
      setIsChecking(false);
    }

    checkStatus();
    return () => {
      isMounted = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = setupFormSchema.safeParse({
      schoolName,
      schoolAddress,
      schoolPhone,
      gstin,
      name,
      phone,
      email,
      password,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    const result = await setupSchool({
      schoolName: parsed.data.schoolName,
      schoolAddress: parsed.data.schoolAddress,
      schoolPhone: parsed.data.schoolPhone,
      gstin: parsed.data.gstin || undefined,
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email || undefined,
      password: parsed.data.password,
    });
    setIsSubmitting(false);

    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }

    router.replace("/dashboard");
  }

  if (isChecking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <Spinner label="Checking school setup" />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Clutch</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            Set up your driving school
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Create your school profile and the first owner account. This can only be done once.
          </p>
        </div>

        {error ? (
          <div className="mb-5">
            <ErrorBanner message={error} onDismiss={() => setError(null)} title="Setup failed" />
          </div>
        ) : null}

        <form className="space-y-5" noValidate onSubmit={handleSubmit}>
          <fieldset className="space-y-4">
            <legend className="text-sm font-semibold text-slate-900">Your school</legend>
            <Input
              error={fieldErrors.schoolName}
              label="School name"
              name="schoolName"
              onChange={(event) => setSchoolName(event.target.value)}
              placeholder="e.g. FirstGear Driving School"
              required
              value={schoolName}
            />
            <Input
              error={fieldErrors.schoolAddress}
              label="School address"
              name="schoolAddress"
              onChange={(event) => setSchoolAddress(event.target.value)}
              placeholder="e.g. Kothrud, Pune"
              required
              value={schoolAddress}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                autoComplete="tel"
                error={fieldErrors.schoolPhone}
                label="School phone"
                name="schoolPhone"
                onChange={(event) => setSchoolPhone(event.target.value)}
                required
                type="tel"
                value={schoolPhone}
              />
              <Input
                error={fieldErrors.gstin}
                label="GSTIN (optional)"
                name="gstin"
                onChange={(event) => setGstin(event.target.value)}
                value={gstin}
              />
            </div>
          </fieldset>

          <fieldset className="space-y-4 border-t border-slate-200 pt-5">
            <legend className="text-sm font-semibold text-slate-900">Owner account</legend>
            <Input
              autoComplete="name"
              error={fieldErrors.name}
              label="Owner name"
              name="name"
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                autoComplete="tel"
                error={fieldErrors.phone}
                label="Owner phone"
                name="phone"
                onChange={(event) => setPhone(event.target.value)}
                required
                type="tel"
                value={phone}
              />
              <Input
                autoComplete="email"
                error={fieldErrors.email}
                label="Owner email (optional)"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                value={email}
              />
            </div>
            <PasswordInput
              autoComplete="new-password"
              error={fieldErrors.password}
              hint="At least 8 characters."
              id="setup-password"
              label="Password"
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              required
              value={password}
            />
          </fieldset>

          <div className="flex justify-end pt-2">
            <Button className="w-full sm:w-auto" isLoading={isSubmitting} type="submit">
              Create school
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
