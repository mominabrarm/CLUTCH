"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { z } from "zod";
import {
  createInstructor,
  createInstructorLeave,
  deleteInstructorLeave,
  getAuthMe,
  getInstructorLeaves,
  getInstructors,
  getSchoolProfile,
  moveLesson,
  updateInstructor,
  type AuthSession,
  type Instructor,
  type InstructorLeave,
  type InstructorStatus,
  type LeaveAffectedLesson,
  type SchoolProfile,
} from "@/lib/api-client";
import {
  formatDateIST,
  formatDateInputIST,
  formatDateTimeIST,
  formatEnumLabel,
  formatRupees,
  formatTimeIST,
  formatVehicleLabel,
  formatWorkHoursLabel,
} from "@/lib/format";
import {
  mobilePhoneSchema,
  optionalEmailSchema,
  passwordSchema,
  personNameSchema,
  sanitizeMobileInput,
} from "@/lib/validation";
import { getWorkHoursValidationError } from "@/lib/work-hours";
import { Badge } from "@/components/ui/badge";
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

const hhmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM format.");

const createInstructorSchema = z.object({
  name: personNameSchema,
  phone: mobilePhoneSchema,
  email: optionalEmailSchema,
  password: passwordSchema,
  gender: z.enum(["FEMALE", "MALE", "OTHER"]),
  workStart: hhmmSchema,
  workEnd: hhmmSchema,
});

const editHoursSchema = z.object({
  workStart: hhmmSchema,
  workEnd: hhmmSchema,
});

type CreateInstructorFieldErrors = {
  name?: string;
  phone?: string;
  email?: string;
  password?: string;
  workStart?: string;
  workEnd?: string;
};

export default function InstructorsPage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile | null>(null);
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [leaves, setLeaves] = useState<InstructorLeave[]>([]);
  const [affectedLessons, setAffectedLessons] = useState<LeaveAffectedLesson[]>([]);
  const [selectedReplacement, setSelectedReplacement] = useState<Record<string, string>>({});
  const [leaveTarget, setLeaveTarget] = useState<Instructor | null>(null);
  const [leaveFromDate, setLeaveFromDate] = useState(formatDateInputIST(new Date()));
  const [leaveToDate, setLeaveToDate] = useState(formatDateInputIST(new Date()));
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [gender, setGender] = useState<"FEMALE" | "MALE" | "OTHER">("FEMALE");
  const [workStart, setWorkStart] = useState("06:00");
  const [workEnd, setWorkEnd] = useState("20:00");
  const [editTarget, setEditTarget] = useState<Instructor | null>(null);
  const [editWorkStart, setEditWorkStart] = useState("06:00");
  const [editWorkEnd, setEditWorkEnd] = useState("13:00");
  const [editHourlyRate, setEditHourlyRate] = useState("0");
  const [editError, setEditError] = useState<string | null>(null);
  const [outsideNotice, setOutsideNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [createFieldErrors, setCreateFieldErrors] = useState<CreateInstructorFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadInstructors = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const [sessionResult, instructorResult, schoolResult, leavesResult] = await Promise.all([
      getAuthMe(),
      getInstructors(),
      getSchoolProfile(),
      getInstructorLeaves(),
    ]);
    if ("data" in sessionResult) setSession(sessionResult.data);
    if ("data" in schoolResult) {
      setSchoolProfile(schoolResult.data);
      setWorkStart(schoolResult.data.openTime);
      setWorkEnd(schoolResult.data.closeTime);
    }
    if ("data" in leavesResult) {
      setLeaves(leavesResult.data.leaves);
      setAffectedLessons(leavesResult.data.affectedLessons);
      setSelectedReplacement((prev) => {
        const next: Record<string, string> = {};
        for (const lesson of leavesResult.data.affectedLessons) {
          const current = prev[lesson.id];
          const valid = current && lesson.freeInstructors.some((inst) => inst.id === current);
          next[lesson.id] = valid ? current : (lesson.freeInstructors[0]?.id ?? "");
        }
        return next;
      });
    }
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
    setCreateFieldErrors({});
    const parsed = createInstructorSchema.safeParse({
      name,
      phone,
      email: email.trim() || undefined,
      password,
      gender,
      workStart,
      workEnd,
    });
    if (!parsed.success) {
      const nextErrors: CreateInstructorFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof CreateInstructorFieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setCreateFieldErrors(nextErrors);
      setFormError(parsed.error.issues[0]?.message ?? "Check instructor details.");
      return;
    }
    const hoursError = getWorkHoursValidationError(
      parsed.data.workStart,
      parsed.data.workEnd,
      schoolProfile ?? undefined
    );
    if (hoursError) {
      setCreateFieldErrors({ [hoursError.field]: hoursError.message });
      setFormError(hoursError.message);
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

  async function handleEditHoursSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editTarget) return;
    setEditError(null);
    const parsed = editHoursSchema.safeParse({
      workStart: editWorkStart,
      workEnd: editWorkEnd,
    });
    if (!parsed.success) {
      setEditError(parsed.error.issues[0]?.message ?? "Check work hours.");
      return;
    }
    const hoursError = getWorkHoursValidationError(
      parsed.data.workStart,
      parsed.data.workEnd,
      schoolProfile ?? undefined
    );
    if (hoursError) {
      setEditError(hoursError.message);
      return;
    }

    setIsSaving(true);
    const rateTrimmed = editHourlyRate.trim();
    if (rateTrimmed && !/^\d+(\.\d{1,2})?$/.test(rateTrimmed)) {
      setIsSaving(false);
      setEditError("Enter a valid hourly rate (e.g. 350 or 350.00).");
      return;
    }
    const result = await updateInstructor(editTarget.id, {
      ...parsed.data,
      ...(rateTrimmed ? { hourlyRate: rateTrimmed } : {}),
    });
    setIsSaving(false);
    if ("error" in result) {
      setEditError(result.error.error.message);
      return;
    }

    const updated = result.data;
    const outsideCount = updated.outsideHoursCount ?? 0;
    setEditTarget(null);
    setSuccess(`${updated.name}: ${formatWorkHoursLabel(updated.workStart, updated.workEnd)}.`);
    if (outsideCount > 0) {
      const noun = outsideCount === 1 ? "upcoming lesson falls" : "upcoming lessons fall";
      setOutsideNotice(
        `${outsideCount} ${noun} outside the new hours. Move ${outsideCount === 1 ? "it" : "them"} from Lessons.`
      );
    } else {
      setOutsideNotice(null);
    }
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

  async function handleSaveLeave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!leaveTarget) return;
    setLeaveError(null);
    if (!leaveFromDate || !leaveToDate) {
      setLeaveError("Choose both start and end dates.");
      return;
    }
    if (leaveToDate < leaveFromDate) {
      setLeaveError("End date must be on or after the start date.");
      return;
    }
    setIsSaving(true);
    const result = await createInstructorLeave(leaveTarget.id, {
      fromDate: leaveFromDate,
      toDate: leaveToDate,
      reason: leaveReason.trim() || undefined,
    });
    setIsSaving(false);
    if ("error" in result) {
      setLeaveError(result.error.error.message);
      return;
    }
    setLeaveTarget(null);
    setLeaveReason("");
    setSuccess(`Marked leave for ${leaveTarget.name}.`);
    await loadInstructors();
  }

  async function handleDeleteLeave(leaveId: string) {
    setError(null);
    setIsSaving(true);
    const result = await deleteInstructorLeave(leaveId);
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setSuccess("Leave removed.");
    await loadInstructors();
  }

  async function handleReassign(lesson: LeaveAffectedLesson) {
    const replacementId = selectedReplacement[lesson.id] ?? lesson.freeInstructors[0]?.id;
    if (!replacementId) {
      setError("No free instructor is available at that time.");
      return;
    }
    setError(null);
    setBusyLessonId(lesson.id);
    const result = await moveLesson(lesson.id, { instructorId: replacementId });
    setBusyLessonId(null);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setSuccess(`Lesson for ${lesson.learnerName} reassigned to ${result.data.instructorName}.`);
    await loadInstructors();
  }

  const isOwner = session?.role === "OWNER";
  const canManageLeave = session?.role === "OWNER" || session?.role === "STAFF";
  const leavesByInstructor = new Map<string, InstructorLeave[]>();
  for (const leave of leaves) {
    const list = leavesByInstructor.get(leave.instructorId) ?? [];
    list.push(leave);
    leavesByInstructor.set(leave.instructorId, list);
  }

  const columns: TableColumn<Instructor>[] = [
    { key: "name", header: "Instructor", render: (instructor) => instructor.name },
    {
      key: "gender",
      header: "Gender",
      render: (instructor) => formatEnumLabel(instructor.gender),
    },
    {
      key: "workHours",
      header: "Work hours (IST)",
      render: (instructor) => (
        <div>
          <span className="block">
            {formatWorkHoursLabel(instructor.workStart, instructor.workEnd)}
          </span>
          {instructor.hourlyRate !== undefined ? (
            <span className="block text-xs text-slate-500 tabular-nums">
              {formatRupees(instructor.hourlyRate)}/hr
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status & leave",
      render: (instructor) => {
        const instLeaves = leavesByInstructor.get(instructor.id) ?? [];
        return (
          <div className="space-y-1.5">
            <StatusBadge status={instructor.status} />
            {instLeaves.map((leave) => (
              <div className="flex flex-wrap items-center gap-1.5 text-xs" key={leave.id}>
                <Badge variant="warning">
                  Leave{" "}
                  {leave.fromDate === leave.toDate
                    ? leave.fromDate
                    : `${leave.fromDate} → ${leave.toDate}`}
                </Badge>
                {canManageLeave ? (
                  <button
                    className="text-[11px] font-medium text-slate-500 underline hover:text-slate-900"
                    onClick={() => handleDeleteLeave(leave.id)}
                    type="button"
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (instructor) =>
        canManageLeave ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              onClick={() => {
                setLeaveError(null);
                const todayStr = formatDateInputIST(new Date());
                setLeaveFromDate(todayStr);
                setLeaveToDate(todayStr);
                setLeaveReason("");
                setLeaveTarget(instructor);
              }}
              size="small"
              variant="secondary"
            >
              Mark leave
            </Button>
            {isOwner ? (
              <>
                <Button
                  onClick={() => {
                    setEditError(null);
                    setEditWorkStart(instructor.workStart);
                    setEditWorkEnd(instructor.workEnd);
                    setEditHourlyRate(instructor.hourlyRate ?? "0");
                    setEditTarget(instructor);
                  }}
                  size="small"
                  variant="secondary"
                >
                  Edit hours
                </Button>
                <Button
                  isLoading={isSaving}
                  onClick={() => handleToggleStatus(instructor)}
                  size="small"
                  variant="secondary"
                >
                  {instructor.status === "ACTIVE" ? "Mark on leave" : "Mark active"}
                </Button>
              </>
            ) : null}
          </div>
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
                className="inline-flex min-h-11 items-center rounded-lg border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#374151] hover:bg-[#F8F9FB]"
                href="/users?role=INSTRUCTOR"
              >
                Users directory
              </Link>
              <Button
                onClick={() => {
                  setFormError(null);
                  if (schoolProfile) {
                    setWorkStart(schoolProfile.openTime);
                    setWorkEnd(schoolProfile.closeTime);
                  }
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
            ? `School open ${schoolProfile.openTime}–${schoolProfile.closeTime} IST · Edit individual work hours, gender, and leave status.`
            : "Manage instructor work hours, gender, and leave status."
        }
        title="Instructors"
      />
      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {outsideNotice ? (
        <ErrorBanner
          message={
            <span>
              {outsideNotice}{" "}
              <Link className="font-semibold underline" href="/lessons">
                Open Lessons
              </Link>
            </span>
          }
          onDismiss={() => setOutsideNotice(null)}
          title="Existing lessons unchanged"
          tone="warning"
        />
      ) : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      {affectedLessons.length > 0 ? (
        <Card className="border-l-4 border-l-amber-500 bg-amber-50/60">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-amber-950">Needs a new instructor</h2>
            <Badge variant="warning">{affectedLessons.length} scheduled</Badge>
          </div>
          <p className="mt-1 text-sm text-amber-900">
            These upcoming lessons fall inside marked instructor leave dates. Reassign them to a
            free instructor at the same time.
          </p>
          <ul className="mt-3 divide-y divide-amber-200 rounded-lg border border-amber-200 bg-white">
            {affectedLessons.map((lesson) => (
              <li
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                key={lesson.id}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 tabular-nums">
                      {formatDateTimeIST(lesson.startsAt)} – {formatTimeIST(lesson.endsAt)}
                    </span>
                    <Badge variant="warning">Needs a new instructor</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {lesson.learnerName} · Currently {lesson.instructorName} ·{" "}
                    {formatVehicleLabel(lesson.vehicleName, lesson.makeModel)}
                  </p>
                </div>
                {lesson.freeInstructors.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Replacement instructor for ${lesson.learnerName}`}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
                      onChange={(event) =>
                        setSelectedReplacement((prev) => ({
                          ...prev,
                          [lesson.id]: event.target.value,
                        }))
                      }
                      value={selectedReplacement[lesson.id] ?? lesson.freeInstructors[0]?.id ?? ""}
                    >
                      {lesson.freeInstructors.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      isLoading={busyLessonId === lesson.id}
                      onClick={() => handleReassign(lesson)}
                      size="small"
                    >
                      Reassign
                    </Button>
                  </div>
                ) : (
                  <span className="text-xs font-medium text-amber-900">
                    No free instructor at this time
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Card>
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
                      <p className="font-semibold text-[#111111]">{instructor.name}</p>
                      <p className="mt-1 text-xs text-[#4B5563]">
                        {formatEnumLabel(instructor.gender)} ·{" "}
                        {formatWorkHoursLabel(instructor.workStart, instructor.workEnd)}
                      </p>
                    </div>
                    <StatusBadge status={instructor.status} />
                  </div>
                  {canManageLeave ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        onClick={() => {
                          setLeaveError(null);
                          const todayStr = formatDateInputIST(new Date());
                          setLeaveFromDate(todayStr);
                          setLeaveToDate(todayStr);
                          setLeaveReason("");
                          setLeaveTarget(instructor);
                        }}
                        size="small"
                        variant="secondary"
                      >
                        Mark leave
                      </Button>
                      {isOwner ? (
                        <>
                          <Button
                            onClick={() => {
                              setEditError(null);
                              setEditWorkStart(instructor.workStart);
                              setEditWorkEnd(instructor.workEnd);
                              setEditHourlyRate(instructor.hourlyRate ?? "0");
                              setEditTarget(instructor);
                            }}
                            size="small"
                            variant="secondary"
                          >
                            Edit hours
                          </Button>
                          <Button
                            isLoading={isSaving}
                            onClick={() => handleToggleStatus(instructor)}
                            size="small"
                            variant="secondary"
                          >
                            {instructor.status === "ACTIVE" ? "Mark on leave" : "Mark active"}
                          </Button>
                        </>
                      ) : null}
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
        <form className="space-y-4" noValidate onSubmit={handleCreate}>
          {formError ? (
            <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />
          ) : null}
          <Input
            error={createFieldErrors.name}
            label="Name"
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
          <Input
            error={createFieldErrors.phone}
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
            error={createFieldErrors.email}
            label="Email (optional)"
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            value={email}
          />
          <Select
            label="Gender"
            onChange={(event) => setGender(event.target.value as "FEMALE" | "MALE" | "OTHER")}
            value={gender}
          >
            <option value="FEMALE">Female</option>
            <option value="MALE">Male</option>
            <option value="OTHER">Other</option>
          </Select>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              error={createFieldErrors.workStart}
              label="Starts work"
              onChange={(event) => setWorkStart(event.target.value)}
              required
              step={schoolProfile ? schoolProfile.slotStepMinutes * 60 : 900}
              type="time"
              value={workStart}
            />
            <Input
              error={createFieldErrors.workEnd}
              label="Finishes work"
              onChange={(event) => setWorkEnd(event.target.value)}
              required
              step={schoolProfile ? schoolProfile.slotStepMinutes * 60 : 900}
              type="time"
              value={workEnd}
            />
          </div>
          <PasswordInput
            autoComplete="new-password"
            error={createFieldErrors.password}
            hint="At least 8 characters with a letter and a number."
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

      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={editTarget ? `Edit hours — ${editTarget.name}` : "Edit work hours"}
      >
        <form className="space-y-4" onSubmit={handleEditHoursSubmit}>
          {editError ? (
            <ErrorBanner message={editError} onDismiss={() => setEditError(null)} tone="warning" />
          ) : null}
          {schoolProfile ? (
            <p className="text-xs text-[#4B5563] tabular-nums">
              Must be between {schoolProfile.openTime} and {schoolProfile.closeTime} (at least 1
              hour, in {schoolProfile.slotStepMinutes}-minute steps).
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Starts work"
              onChange={(event) => setEditWorkStart(event.target.value)}
              required
              step={schoolProfile ? schoolProfile.slotStepMinutes * 60 : 900}
              type="time"
              value={editWorkStart}
            />
            <Input
              label="Finishes work"
              onChange={(event) => setEditWorkEnd(event.target.value)}
              required
              step={schoolProfile ? schoolProfile.slotStepMinutes * 60 : 900}
              type="time"
              value={editWorkEnd}
            />
          </div>
          <Input
            inputMode="decimal"
            label="Hourly rate (₹)"
            onChange={(event) => setEditHourlyRate(event.target.value)}
            placeholder="e.g. 350.00"
            value={editHourlyRate}
          />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setEditTarget(null)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              Save hours
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        isOpen={Boolean(leaveTarget)}
        onClose={() => setLeaveTarget(null)}
        title={leaveTarget ? `Mark leave — ${leaveTarget.name}` : "Mark leave"}
      >
        <form className="space-y-4" onSubmit={handleSaveLeave}>
          {leaveError ? (
            <ErrorBanner
              message={leaveError}
              onDismiss={() => setLeaveError(null)}
              tone="warning"
            />
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="From date"
              onChange={(event) => setLeaveFromDate(event.target.value)}
              required
              type="date"
              value={leaveFromDate}
            />
            <Input
              label="To date"
              min={leaveFromDate}
              onChange={(event) => setLeaveToDate(event.target.value)}
              required
              type="date"
              value={leaveToDate}
            />
          </div>
          <Input
            label="Reason (optional)"
            onChange={(event) => setLeaveReason(event.target.value)}
            placeholder="e.g. Personal leave, medical appointment"
            value={leaveReason}
          />
          <p className="text-xs text-slate-600">
            New bookings will exclude {leaveTarget?.name ?? "this instructor"} on{" "}
            {leaveFromDate === leaveToDate
              ? formatDateIST(`${leaveFromDate}T00:00:00+05:30`)
              : `${formatDateIST(`${leaveFromDate}T00:00:00+05:30`)} – ${formatDateIST(`${leaveToDate}T00:00:00+05:30`)}`}
            . Existing scheduled lessons will be flagged so you can reassign them.
          </p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setLeaveTarget(null)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              Save leave
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
