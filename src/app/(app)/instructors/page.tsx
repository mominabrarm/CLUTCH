"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { z } from "zod";
import {
  createInstructor,
  getAuthMe,
  getInstructors,
  getSchoolProfile,
  updateInstructor,
  type AuthSession,
  type Instructor,
  type InstructorStatus,
  type SchoolProfile,
} from "@/lib/api-client";
import { formatEnumLabel, formatShiftLabel } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordInput } from "@/components/ui/password-input";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, type TableColumn } from "@/components/ui/table";
import { Toast } from "@/components/ui/toast";

const createInstructorSchema = z.object({
  name: z.string().trim().min(1, "Enter instructor name."),
  phone: z.string().trim().min(1, "Enter phone number."),
  email: z.string().optional(),
  password: z.string().min(6, "Temporary password must be at least 6 characters."),
  gender: z.enum(["FEMALE", "MALE", "OTHER"]),
  shift: z.enum(["MORNING", "EVENING"]),
});

export default function InstructorsPage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile | null>(null);
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [gender, setGender] = useState<"FEMALE" | "MALE" | "OTHER">("FEMALE");
  const [shift, setShift] = useState<"MORNING" | "EVENING">("MORNING");
  const [formError, setFormError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadInstructors = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const [sessionResult, instructorResult, schoolResult] = await Promise.all([
      getAuthMe(),
      getInstructors(),
      getSchoolProfile(),
    ]);
    if ("data" in sessionResult) setSession(sessionResult.data);
    if ("data" in schoolResult) setSchoolProfile(schoolResult.data);
    if ("error" in instructorResult) {
      setError(instructorResult.error.error.message);
      setInstructors([]);
    } else {
      setInstructors(instructorResult.data.items);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadInstructors();
  }, [loadInstructors]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const parsed = createInstructorSchema.safeParse({
      name,
      phone,
      email: email.trim() || undefined,
      password,
      gender,
      shift,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check instructor details.");
      return;
    }

    setIsSaving(true);
    const result = await createInstructor(parsed.data);
    setIsSaving(false);
    if ("error" in result) {
      setFormError(result.error.error.message);
      return;
    }

    setIsCreateOpen(false);
    setName("");
    setPhone("");
    setEmail("");
    setPassword("");
    setSuccess(`${result.data.name} added as instructor.`);
    await loadInstructors();
  }

  async function handleToggleStatus(instructor: Instructor) {
    const nextStatus: InstructorStatus = instructor.status === "ACTIVE" ? "ON_LEAVE" : "ACTIVE";
    setError(null);
    setIsSaving(true);
    const result = await updateInstructor(instructor.id, { status: nextStatus });
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setSuccess(`${instructor.name} marked ${formatEnumLabel(nextStatus).toLowerCase()}.`);
    await loadInstructors();
  }

  const isOwner = session?.role === "OWNER";

  const columns: TableColumn<Instructor>[] = [
    { key: "name", header: "Instructor", render: (instructor) => instructor.name },
    {
      key: "gender",
      header: "Gender",
      render: (instructor) => formatEnumLabel(instructor.gender),
    },
    {
      key: "shift",
      header: "Shift (IST)",
      render: (instructor) =>
        schoolProfile
          ? formatShiftLabel(instructor.shift, schoolProfile)
          : formatEnumLabel(instructor.shift),
    },
    {
      key: "status",
      header: "Status",
      render: (instructor) => <StatusBadge status={instructor.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (instructor) =>
        isOwner ? (
          <Button
            isLoading={isSaving}
            onClick={() => handleToggleStatus(instructor)}
            size="small"
            variant="secondary"
          >
            {instructor.status === "ACTIVE" ? "Mark on leave" : "Mark active"}
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={
          isOwner ? (
            <div className="flex flex-wrap gap-2">
              <Link
                className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                href="/users?role=INSTRUCTOR"
              >
                Users directory
              </Link>
              <Button
                onClick={() => {
                  setFormError(null);
                  setIsCreateOpen(true);
                }}
              >
                Add instructor
              </Button>
            </div>
          ) : undefined
        }
        description={
          schoolProfile
            ? `Instructor shifts (${formatShiftLabel("MORNING", schoolProfile)}, ${formatShiftLabel("EVENING", schoolProfile)} IST), gender, and leave status.`
            : "Instructor shifts, gender, and leave status."
        }
        title="Instructors"
      />
      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}
      {isLoading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner label="Loading instructors" />
        </div>
      ) : instructors.length ? (
        <>
          <div className="hidden sm:block">
            <Table columns={columns} getRowKey={(instructor) => instructor.id} rows={instructors} />
          </div>
          <ul className="space-y-3 sm:hidden">
            {instructors.map((instructor) => (
              <li key={instructor.id}>
                <Card className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{instructor.name}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        {formatEnumLabel(instructor.gender)} ·{" "}
                        {schoolProfile
                          ? formatShiftLabel(instructor.shift, schoolProfile)
                          : formatEnumLabel(instructor.shift)}
                      </p>
                    </div>
                    <StatusBadge status={instructor.status} />
                  </div>
                  {isOwner ? (
                    <div className="flex justify-end">
                      <Button
                        isLoading={isSaving}
                        onClick={() => handleToggleStatus(instructor)}
                        size="small"
                        variant="secondary"
                      >
                        {instructor.status === "ACTIVE" ? "Mark on leave" : "Mark active"}
                      </Button>
                    </div>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          description="Instructors added via Users will appear here."
          title="No instructors"
        />
      )}

      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Add instructor (creates user account)"
      >
        <form className="space-y-4" onSubmit={handleCreate}>
          {formError ? (
            <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />
          ) : null}
          <Input
            label="Name"
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
          <Input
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
          <PasswordInput
            autoComplete="new-password"
            label="Temporary password"
            onChange={(event) => setPassword(event.target.value)}
            required
            value={password}
          />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setIsCreateOpen(false)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              Create instructor
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
