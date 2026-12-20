"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { z } from "zod";
import { getAuthMe, getSchoolProfile, updateSchoolProfile } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Toast } from "@/components/ui/toast";
import { formatSchoolToastPrefix } from "@/lib/format";
import { GSTIN_REGEX, schoolPhoneSchema } from "@/lib/validation";

const hhmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM format.");

const settingsSchema = z
  .object({
    name: z.string().trim().min(1, "Enter the school name.").max(120),
    address: z.string().trim().min(1, "Enter the school address.").max(300),
    phone: schoolPhoneSchema,
    gstin: z
      .string()
      .trim()
      .transform((value) => (value === "" ? undefined : value.toUpperCase()))
      .refine(
        (value) => value === undefined || GSTIN_REGEX.test(value),
        "Enter a valid 15-character GSTIN, e.g. 27ABCDE1234F1Z5."
      )
      .optional(),
    openTime: hhmmSchema,
    closeTime: hhmmSchema,
    slotStepMinutes: z.enum(["15", "30", "60"]),
  })
  .refine((data) => data.openTime < data.closeTime, {
    message: "Opening time must be earlier than closing time.",
    path: ["closeTime"],
  });

type SlotStepOption = "15" | "30" | "60";

type FormSnapshot = {
  name: string;
  address: string;
  phone: string;
  gstin: string;
  openTime: string;
  closeTime: string;
  slotStepMinutes: SlotStepOption;
};

type FieldErrors = Partial<Record<keyof FormSnapshot, string>>;

function toSlotStepOption(value: number): SlotStepOption {
  if (value === 30) return "30";
  if (value === 60) return "60";
  return "15";
}

function parseHhmmMinutes(hhmm: string): number | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null;
  const [hoursStr, minutesStr] = hhmm.split(":");
  return Number(hoursStr) * 60 + Number(minutesStr);
}

function formatMinutesHhmm(totalMinutes: number): string {
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const mins = String(totalMinutes % 60).padStart(2, "0");
  return `${hours}:${mins}`;
}

function buildStartTimesPreview(openTime: string, closeTime: string, step: SlotStepOption): string {
  const openMin = parseHhmmMinutes(openTime);
  const closeMin = parseHhmmMinutes(closeTime);
  const stepNum = Number(step);
  if (openMin === null || closeMin === null || closeMin <= openMin) {
    return "Enter valid opening and closing times to preview lesson start times.";
  }

  const samples: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    const candidate = openMin + i * stepNum;
    if (candidate < closeMin) {
      samples.push(formatMinutesHhmm(candidate));
    }
  }
  const sampleText = samples.length ? samples.join(", ") : openTime;
  return `Lessons can start at ${sampleText} … last start depends on lesson length; school closes ${closeTime}.`;
}

export default function SettingsPage() {
  const [isOwner, setIsOwner] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [openTime, setOpenTime] = useState("06:00");
  const [closeTime, setCloseTime] = useState("20:00");
  const [slotStepMinutes, setSlotStepMinutes] = useState<SlotStepOption>("15");
  const [savedSnapshot, setSavedSnapshot] = useState<FormSnapshot | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const sessionResult = await getAuthMe();
    if ("error" in sessionResult) {
      setError({
        code: sessionResult.error.error.code,
        message: sessionResult.error.error.message,
      });
      setIsLoading(false);
      return;
    }

    if (sessionResult.data.role !== "OWNER") {
      setIsOwner(false);
      setIsLoading(false);
      return;
    }

    setIsOwner(true);
    const profileResult = await getSchoolProfile();
    if ("error" in profileResult) {
      setError({
        code: profileResult.error.error.code,
        message: profileResult.error.error.message,
      });
    } else {
      const profile = profileResult.data;
      const snapshot: FormSnapshot = {
        name: profile.name,
        address: profile.address,
        phone: profile.phone,
        gstin: profile.gstin ?? "",
        openTime: profile.openTime,
        closeTime: profile.closeTime,
        slotStepMinutes: toSlotStepOption(profile.slotStepMinutes),
      };
      setName(snapshot.name);
      setAddress(snapshot.address);
      setPhone(snapshot.phone);
      setGstin(snapshot.gstin);
      setOpenTime(snapshot.openTime);
      setCloseTime(snapshot.closeTime);
      setSlotStepMinutes(snapshot.slotStepMinutes);
      setSavedSnapshot(snapshot);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const hasChanges = useMemo(() => {
    if (!savedSnapshot) return false;
    return (
      name.trim() !== savedSnapshot.name ||
      address.trim() !== savedSnapshot.address ||
      phone.trim() !== savedSnapshot.phone ||
      gstin.trim().toUpperCase() !== savedSnapshot.gstin.trim().toUpperCase() ||
      openTime !== savedSnapshot.openTime ||
      closeTime !== savedSnapshot.closeTime ||
      slotStepMinutes !== savedSnapshot.slotStepMinutes
    );
  }, [address, closeTime, gstin, name, openTime, phone, savedSnapshot, slotStepMinutes]);

  const startTimesPreview = useMemo(
    () => buildStartTimesPreview(openTime, closeTime, slotStepMinutes),
    [closeTime, openTime, slotStepMinutes]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setFieldErrors({});

    const parsed = settingsSchema.safeParse({
      name,
      address,
      phone,
      gstin,
      openTime,
      closeTime,
      slotStepMinutes,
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

    setIsSaving(true);
    const result = await updateSchoolProfile({
      name: parsed.data.name,
      address: parsed.data.address,
      phone: parsed.data.phone,
      gstin: parsed.data.gstin ?? null,
      openTime: parsed.data.openTime,
      closeTime: parsed.data.closeTime,
      slotStepMinutes: Number(parsed.data.slotStepMinutes) as 15 | 30 | 60,
    });
    setIsSaving(false);

    if ("error" in result) {
      setError({
        code: result.error.error.code,
        message: result.error.error.message,
      });
      return;
    }

    const updated = result.data;
    const nextSnapshot: FormSnapshot = {
      name: updated.name,
      address: updated.address,
      phone: updated.phone,
      gstin: updated.gstin ?? "",
      openTime: updated.openTime,
      closeTime: updated.closeTime,
      slotStepMinutes: toSlotStepOption(updated.slotStepMinutes),
    };
    setName(nextSnapshot.name);
    setAddress(nextSnapshot.address);
    setPhone(nextSnapshot.phone);
    setGstin(nextSnapshot.gstin);
    setOpenTime(nextSnapshot.openTime);
    setCloseTime(nextSnapshot.closeTime);
    setSlotStepMinutes(nextSnapshot.slotStepMinutes);
    setSavedSnapshot(nextSnapshot);
    setSuccess(`${formatSchoolToastPrefix(updated.name)}: settings saved`);
  }

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Spinner label="Loading school settings" />
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <PageHeader
          description="Manage school profile details and opening hours."
          title="Settings"
        />
        <EmptyState
          description="Only the school owner can view or update these settings."
          title="Owner access required"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        description="School identity, GSTIN, opening hours, and booking start times."
        title="Settings"
      />

      {error ? (
        <ErrorBanner
          code={error.code}
          message={error.message}
          onDismiss={() => setError(null)}
          tone={error.code === "VALIDATION_FAILED" ? "warning" : undefined}
        />
      ) : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      <Card>
        <form className="space-y-6" noValidate onSubmit={handleSubmit}>
          <fieldset className="space-y-4">
            <legend className="text-sm font-semibold text-[#111111]">School details</legend>
            <p className="text-xs text-[#4B5563]">
              School details: shown on the login page, invoices and learner pages
            </p>
            <Input
              error={fieldErrors.name}
              label="School name"
              name="name"
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
            <Input
              error={fieldErrors.address}
              label="Address"
              name="address"
              onChange={(event) => setAddress(event.target.value)}
              required
              value={address}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                autoComplete="tel"
                error={fieldErrors.phone}
                label="School phone (shown to learners)"
                name="phone"
                onChange={(event) => setPhone(event.target.value)}
                required
                type="tel"
                value={phone}
              />
              <Input
                error={fieldErrors.gstin}
                hint="15 characters, printed on invoices, e.g. 27ABCDE1234F1Z5"
                label="GSTIN (optional)"
                maxLength={15}
                name="gstin"
                onChange={(event) => setGstin(event.target.value.toUpperCase())}
                placeholder="27ABCDE1234F1Z5"
                value={gstin}
              />
            </div>
          </fieldset>

          <fieldset className="space-y-4 border-t border-[#E5E7EB] pt-5">
            <legend className="text-sm font-semibold text-[#111111]">Opening hours</legend>
            <p className="text-xs text-[#4B5563]">
              Opening hours: lessons can only be booked inside these times
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                error={fieldErrors.openTime}
                label="Opening time (IST)"
                name="openTime"
                onChange={(event) => setOpenTime(event.target.value)}
                required
                type="time"
                value={openTime}
              />
              <Input
                error={fieldErrors.closeTime}
                label="Closing time (IST)"
                name="closeTime"
                onChange={(event) => setCloseTime(event.target.value)}
                required
                type="time"
                value={closeTime}
              />
            </div>
            <p className="text-xs text-[#4B5563]">
              Each instructor&apos;s working hours are set in{" "}
              <Link className="font-medium text-primary underline" href="/instructors">
                Instructors
              </Link>
              .
            </p>
          </fieldset>

          <fieldset className="space-y-4 border-t border-[#E5E7EB] pt-5">
            <legend className="text-sm font-semibold text-[#111111]">Booking start times</legend>
            <div className="max-w-xs">
              <Select
                error={fieldErrors.slotStepMinutes}
                label="Lesson start times every"
                name="slotStepMinutes"
                onChange={(event) =>
                  setSlotStepMinutes(toSlotStepOption(Number(event.target.value)))
                }
                value={slotStepMinutes}
              >
                <option value="15">15 min</option>
                <option value="30">30 min</option>
                <option value="60">60 min</option>
              </Select>
            </div>
            <p className="rounded-md bg-[#F8F9FB] px-3 py-2 text-xs text-[#374151] tabular-nums">
              {startTimesPreview}
            </p>
            <p className="text-xs text-[#4B5563]">
              Lesson length is set per course in{" "}
              <Link className="font-medium text-[#E45732] underline" href="/courses">
                Courses
              </Link>{" "}
              (20–120 minutes)
            </p>
          </fieldset>

          <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
            <p className="text-xs text-[#4B5563]">
              {hasChanges ? "You have unsaved changes." : "All settings saved."}
            </p>
            <Button disabled={!hasChanges} isLoading={isSaving} type="submit">
              Save settings
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
