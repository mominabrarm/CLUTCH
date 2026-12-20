"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getPublicSchoolProfile,
  getSignupCourses,
  signupLearner,
  type Course,
} from "@/lib/api-client";
import { formatRupees } from "@/lib/format";
import { sanitizeMobileInput, signupFormSchema } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";

type FieldErrors = Partial<
  Record<
    | "name"
    | "phone"
    | "email"
    | "dateOfBirth"
    | "vehicleType"
    | "preferredCourseId"
    | "pickupAddress"
    | "password"
    | "confirmPassword",
    string
  >
>;

export default function SignupPage() {
  const router = useRouter();
  const [schoolName, setSchoolName] = useState("FirstGear Driving School");
  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoadingCourses, setIsLoadingCourses] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [vehicleType, setVehicleType] = useState<"CAR" | "SCOOTER">("CAR");
  const [preferredCourseId, setPreferredCourseId] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadSignupData() {
      const [schoolResult, coursesResult] = await Promise.all([
        getPublicSchoolProfile(),
        getSignupCourses(),
      ]);
      if (!isMounted) return;
      if ("data" in schoolResult) setSchoolName(schoolResult.data.name);
      if ("data" in coursesResult) {
        setCourses(coursesResult.data.items);
        const firstCar = coursesResult.data.items.find((item) => item.vehicleType === "CAR");
        if (firstCar) setPreferredCourseId(firstCar.id);
      }
      setIsLoadingCourses(false);
    }
    loadSignupData();
    return () => {
      isMounted = false;
    };
  }, []);

  const filteredCourses = useMemo(
    () => courses.filter((course) => course.vehicleType === vehicleType),
    [courses, vehicleType]
  );

  useEffect(() => {
    if (!filteredCourses.some((course) => course.id === preferredCourseId)) {
      setPreferredCourseId(filteredCourses[0]?.id ?? "");
    }
  }, [filteredCourses, preferredCourseId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = signupFormSchema.safeParse({
      name,
      phone,
      email,
      dateOfBirth,
      vehicleType,
      preferredCourseId,
      pickupAddress,
      password,
      confirmPassword,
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
    const result = await signupLearner({
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      dateOfBirth: parsed.data.dateOfBirth,
      vehicleType: parsed.data.vehicleType,
      preferredCourseId: parsed.data.preferredCourseId,
      pickupAddress: parsed.data.pickupAddress,
      password: parsed.data.password,
    });
    setIsSubmitting(false);

    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }

    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("clutch_signup_welcome", result.data.message);
    }
    router.replace("/my-lessons?welcome=1");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8F9FB] px-4 py-10">
      <div className="w-full max-w-lg rounded-lg border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-[#111111]">{schoolName}</h1>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-[#E45732]">
            Powered by Clutch
          </p>
          <p className="mt-2 text-sm text-[#4B5563]">
            Create your learner account to request a course and book a trial lesson.
          </p>
        </div>

        {error ? (
          <div className="mb-5">
            <ErrorBanner message={error} onDismiss={() => setError(null)} title="Sign up failed" />
          </div>
        ) : null}

        {isLoadingCourses ? (
          <div className="flex min-h-40 items-center justify-center">
            <Spinner label="Loading courses" />
          </div>
        ) : (
          <form className="space-y-4" noValidate onSubmit={handleSubmit}>
            <Input
              autoComplete="name"
              error={fieldErrors.name}
              label="Full name"
              name="name"
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Aarav Mehta"
              required
              value={name}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                autoComplete="tel"
                error={fieldErrors.phone}
                inputMode="numeric"
                label="Mobile number"
                maxLength={10}
                name="phone"
                onChange={(event) => setPhone(sanitizeMobileInput(event.target.value))}
                placeholder="10 digits starting 6–9"
                required
                type="tel"
                value={phone}
              />
              <Input
                autoComplete="email"
                error={fieldErrors.email}
                label="Email (optional)"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                type="email"
                value={email}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                error={fieldErrors.vehicleType}
                label="Vehicle type"
                name="vehicleType"
                onChange={(event) => setVehicleType(event.target.value as "CAR" | "SCOOTER")}
                value={vehicleType}
              >
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
              </Select>
              <Input
                error={fieldErrors.dateOfBirth}
                hint={
                  vehicleType === "CAR" ? "Minimum age 18 for car" : "Minimum age 16 for scooter"
                }
                label="Date of birth"
                name="dateOfBirth"
                onChange={(event) => setDateOfBirth(event.target.value)}
                required
                type="date"
                value={dateOfBirth}
              />
            </div>

            <Select
              error={fieldErrors.preferredCourseId}
              label="Preferred course"
              name="preferredCourseId"
              onChange={(event) => setPreferredCourseId(event.target.value)}
              placeholder="Choose a course"
              value={preferredCourseId}
            >
              {filteredCourses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name} · {course.lessonCount} lessons · {formatRupees(course.price)}
                </option>
              ))}
            </Select>

            <Input
              error={fieldErrors.pickupAddress}
              label="Pickup area"
              name="pickupAddress"
              onChange={(event) => setPickupAddress(event.target.value)}
              placeholder="5–120 characters, e.g. Paud Road, Kothrud"
              required
              value={pickupAddress}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <PasswordInput
                autoComplete="new-password"
                error={fieldErrors.password}
                hint="8+ chars with a letter and a number."
                id="signup-password"
                label="Password"
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                required
                value={password}
              />
              <PasswordInput
                autoComplete="new-password"
                error={fieldErrors.confirmPassword}
                id="signup-confirm-password"
                label="Confirm password"
                name="confirmPassword"
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                value={confirmPassword}
              />
            </div>

            <div className="flex flex-col gap-3 pt-2">
              <Button className="w-full" isLoading={isSubmitting} type="submit">
                Sign up
              </Button>
              <p className="text-center text-sm text-[#4B5563]">
                Already have an account?{" "}
                <Link className="font-medium text-[#E45732] hover:underline" href="/login">
                  Sign in
                </Link>
              </p>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
