"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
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

const hhmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM format.");

const settingsSchema = z
  .object({
    name: z.string().trim().min(1, "Enter the school name.").max(120),
    address: z.string().trim().min(1, "Enter the school address.").max(300),
    phone: z.string().trim().min(5, "Enter a valid school phone.").max(30),
    gstin: z.string().trim().max(30).optional(),
    openTime: hhmmSchema,
    closeTime: hhmmSchema,
    slotStepMinutes: z.enum(["15", "30"]),
    morningShiftEnd: hhmmSchema,
  })
  .refine((data) => data.openTime < data.closeTime, {
    message: "Opening time must be earlier than closing time.",
    path: ["closeTime"],
  })
  .refine((data) => data.morningShiftEnd > data.openTime && data.morningShiftEnd < data.closeTime, {
    message: "Morning shift end must be between opening and closing times.",
    path: ["morningShiftEnd"],
  });

type FieldErrors = Partial<Record<keyof z.infer<typeof settingsSchema>, string>>;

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
  const [slotStepMinutes, setSlotStepMinutes] = useState<"15" | "30">("15");
  const [morningShiftEnd, setMorningShiftEnd] = useState("13:00");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const sessionResult = await getAuthMe();
    if ("error" in sessionResult) {
      setError(sessionResult.error.error.message);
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
      setError(profileResult.error.error.message);
    } else {
      const profile = profileResult.data;
      setName(profile.name);
      setAddress(profile.address);
      setPhone(profile.phone);
      setGstin(profile.gstin ?? "");
      setOpenTime(profile.openTime);
      setCloseTime(profile.closeTime);
      setSlotStepMinutes(profile.slotStepMinutes === 30 ? "30" : "15");
      setMorningShiftEnd(profile.morningShiftEnd);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setFieldErrors({});

    const parsed = settingsSchema.safeParse({
      name,
      address,
      phone,
      gstin: gstin.trim() || undefined,
      openTime,
      closeTime,
      slotStepMinutes,
      morningShiftEnd,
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
      slotStepMinutes: parsed.data.slotStepMinutes === "30" ? 30 : 15,
      morningShiftEnd: parsed.data.morningShiftEnd,
    });
    setIsSaving(false);

    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }

    const updated = result.data;
    setName(updated.name);
    setAddress(updated.address);
    setPhone(updated.phone);
    setGstin(updated.gstin ?? "");
    setOpenTime(updated.openTime);
    setCloseTime(updated.closeTime);
    setSlotStepMinutes(updated.slotStepMinutes === 30 ? "30" : "15");
    setMorningShiftEnd(updated.morningShiftEnd);
    setSuccess(`${formatSchoolToastPrefix(updated.name)}: school settings saved.`);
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
          description="Manage school profile details and booking hours."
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
        description="School contact details, GSTIN, booking hours, slot step, and shift split."
        title="Settings"
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      <Card>
        <form className="space-y-6" noValidate onSubmit={handleSubmit}>
          <fieldset className="space-y-4">
            <legend className="text-sm font-semibold text-slate-900">School profile</legend>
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
                label="Phone"
                name="phone"
                onChange={(event) => setPhone(event.target.value)}
                required
                type="tel"
                value={phone}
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
            <legend className="text-sm font-semibold text-slate-900">Hours and scheduling</legend>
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
              <Select
                error={fieldErrors.slotStepMinutes}
                label="Slot step"
                name="slotStepMinutes"
                onChange={(event) => setSlotStepMinutes(event.target.value === "30" ? "30" : "15")}
                value={slotStepMinutes}
              >
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
              </Select>
              <Input
                error={fieldErrors.morningShiftEnd}
                hint="Morning shift runs from opening time until here; evening runs until closing time."
                label="Morning shift end (IST)"
                name="morningShiftEnd"
                onChange={(event) => setMorningShiftEnd(event.target.value)}
                required
                type="time"
                value={morningShiftEnd}
              />
            </div>
          </fieldset>

          <div className="flex justify-end pt-2">
            <Button isLoading={isSaving} type="submit">
              Save settings
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
