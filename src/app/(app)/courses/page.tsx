"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import {
  createCourse,
  getAuthMe,
  getCourses,
  updateCourse,
  type AuthSession,
  type Course,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Table, type TableColumn } from "@/components/ui/table";
import { Toast } from "@/components/ui/toast";
import { formatEnumLabel, formatRupees } from "@/lib/format";
import { lessonDurationSchema, positiveMoneySchema } from "@/lib/validation";

const courseSchema = z.object({
  name: z.string().trim().min(1, "Enter a course name."),
  vehicleType: z.enum(["CAR", "SCOOTER"]),
  price: positiveMoneySchema,
  lessonCount: z.coerce.number().int().min(1, "At least 1 lesson."),
  lessonMinutes: lessonDurationSchema,
  extraLessonPrice: positiveMoneySchema,
  includesLicenceService: z.boolean(),
});

type CourseFieldErrors = {
  name?: string;
  price?: string;
  lessonCount?: string;
  lessonMinutes?: string;
  extraLessonPrice?: string;
};

export default function CoursesPage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CourseFieldErrors>({});
  const [success, setSuccess] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [vehicleType, setVehicleType] = useState<"CAR" | "SCOOTER">("CAR");
  const [price, setPrice] = useState("");
  const [lessonCount, setLessonCount] = useState("");
  const [lessonMinutes, setLessonMinutes] = useState("");
  const [extraLessonPrice, setExtraLessonPrice] = useState("450.00");
  const [includesLicenceService, setIncludesLicenceService] = useState(false);

  const loadCourses = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const [sessionResult, courseResult] = await Promise.all([getAuthMe(), getCourses()]);
    if ("data" in sessionResult) setSession(sessionResult.data);
    if ("error" in courseResult) {
      setError(courseResult.error.error.message);
      setCourses([]);
    } else {
      setCourses(courseResult.data.items);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  function openCreateModal() {
    setEditingCourse(null);
    setFormError(null);
    setFieldErrors({});
    setName("");
    setVehicleType("CAR");
    setPrice("");
    setLessonCount("20");
    setLessonMinutes("45");
    setExtraLessonPrice("450.00");
    setIncludesLicenceService(false);
    setIsModalOpen(true);
  }

  function openEditModal(course: Course) {
    setEditingCourse(course);
    setFormError(null);
    setFieldErrors({});
    setName(course.name);
    setVehicleType(course.vehicleType);
    setPrice(course.price);
    setLessonCount(String(course.lessonCount));
    setLessonMinutes(String(course.lessonMinutes));
    setExtraLessonPrice(course.extraLessonPrice);
    setIncludesLicenceService(course.includesLicenceService);
    setIsModalOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    const parsed = courseSchema.safeParse({
      name,
      vehicleType,
      price,
      lessonCount,
      lessonMinutes,
      extraLessonPrice,
      includesLicenceService,
    });
    if (!parsed.success) {
      const nextErrors: CourseFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof CourseFieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setFormError(parsed.error.issues[0]?.message ?? "Check the course details.");
      return;
    }

    setIsSaving(true);
    const result = editingCourse
      ? await updateCourse(editingCourse.id, parsed.data)
      : await createCourse(parsed.data);
    setIsSaving(false);
    if ("error" in result) {
      setFormError(result.error.error.message);
      return;
    }

    setIsModalOpen(false);
    setSuccess(editingCourse ? "Course updated." : "Course added.");
    await loadCourses();
  }

  const isOwner = session?.role === "OWNER";

  const columns: TableColumn<Course>[] = [
    { key: "name", header: "Course", render: (course) => course.name },
    { key: "vehicleType", header: "Vehicle", render: (course) => formatEnumLabel(course.vehicleType) },
    {
      key: "lessons",
      header: "Lessons",
      align: "right",
      render: (course) => course.lessonCount,
    },
    {
      key: "duration",
      header: "Length",
      align: "right",
      render: (course) => `${course.lessonMinutes} min`,
    },
    {
      key: "price",
      header: "Course price",
      align: "right",
      render: (course) => formatRupees(course.price),
    },
    {
      key: "extraPrice",
      header: "Extra lesson",
      align: "right",
      render: (course) => formatRupees(course.extraLessonPrice),
    },
    {
      key: "licence",
      header: "Licence service",
      render: (course) => (
        <Badge variant={course.includesLicenceService ? "success" : "neutral"}>
          {course.includesLicenceService ? "Included" : "No"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (course) =>
        isOwner ? (
          <Button onClick={() => openEditModal(course)} size="small" variant="secondary">
            Edit
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={isOwner ? <Button onClick={openCreateModal}>Add course</Button> : undefined}
        description="Course fees (excluding 18% GST), lesson counts, durations, and extra-lesson rates."
        title="Courses"
      />
      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}
      {isLoading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner label="Loading courses" />
        </div>
      ) : courses.length ? (
        <>
          <div className="hidden md:block">
            <Table columns={columns} getRowKey={(course) => course.id} rows={courses} />
          </div>
          <ul className="space-y-3 md:hidden">
            {courses.map((course) => (
              <li key={course.id}>
                <Card className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#111111]">{course.name}</p>
                      <p className="text-xs text-[#4B5563] tabular-nums">
                        {formatEnumLabel(course.vehicleType)} · {course.lessonCount} lessons ×{" "}
                        {course.lessonMinutes} min
                      </p>
                    </div>
                    <Badge variant={course.includesLicenceService ? "success" : "neutral"}>
                      {course.includesLicenceService ? "Licence incl." : "Course only"}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-sm tabular-nums">
                    <span className="font-semibold text-[#111111]">
                      {formatRupees(course.price)}
                    </span>
                    <span className="text-[#4B5563]">
                      Extra {formatRupees(course.extraLessonPrice)}
                    </span>
                  </div>
                  {isOwner ? (
                    <div className="flex justify-end pt-1">
                      <Button
                        onClick={() => openEditModal(course)}
                        size="small"
                        variant="secondary"
                      >
                        Edit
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
          description="Add your school's courses to make them available for enrollment."
          title="No courses"
        />
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCourse ? "Edit course" : "Add course"}
      >
        <form className="space-y-4" noValidate onSubmit={handleSubmit}>
          {formError ? (
            <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />
          ) : null}
          <Input
            error={fieldErrors.name}
            label="Course name"
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
          <Select
            label="Vehicle type"
            onChange={(event) => setVehicleType(event.target.value as "CAR" | "SCOOTER")}
            value={vehicleType}
          >
            <option value="CAR">Car</option>
            <option value="SCOOTER">Scooter</option>
          </Select>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              error={fieldErrors.price}
              inputMode="decimal"
              label="Course price (INR)"
              onChange={(event) => setPrice(event.target.value)}
              required
              type="text"
              value={price}
            />
            <Input
              error={fieldErrors.extraLessonPrice}
              inputMode="decimal"
              label="Extra lesson price (INR)"
              onChange={(event) => setExtraLessonPrice(event.target.value)}
              required
              type="text"
              value={extraLessonPrice}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              error={fieldErrors.lessonCount}
              label="Lesson count"
              onChange={(event) => setLessonCount(event.target.value)}
              required
              type="number"
              value={lessonCount}
            />
            <Input
              error={fieldErrors.lessonMinutes}
              hint="20–120 minutes, step 5"
              label="Lesson length (minutes)"
              max={120}
              min={20}
              onChange={(event) => setLessonMinutes(event.target.value)}
              required
              step={5}
              type="number"
              value={lessonMinutes}
            />
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm text-[#111827]">
            <input
              checked={includesLicenceService}
              className="size-4 accent-primary"
              onChange={(event) => setIncludesLicenceService(event.target.checked)}
              type="checkbox"
            />
            Includes licence service
          </label>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setIsModalOpen(false)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              {editingCourse ? "Save changes" : "Add course"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
