"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { LessonBoard } from "@/components/lesson-board";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateInputIST, getIstDayRange } from "@/lib/format";

export default function LessonsPage() {
  const [date, setDate] = useState(formatDateInputIST(new Date()));
  const range = useMemo(() => getIstDayRange(date), [date]);

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={
          <Link
            className="inline-flex min-h-11 items-center rounded-lg bg-[#E45732] px-4 text-sm font-medium text-white hover:bg-[#E45732]-dark"
            href="/booking"
          >
            Book lesson
          </Link>
        }
        description="Inspect daily timetable and move or cancel scheduled lessons."
        title="Lessons"
      />
      <div className="max-w-xs">
        <Input
          label="Date (IST)"
          onChange={(event) => setDate(event.target.value)}
          type="date"
          value={date}
        />
      </div>
      <LessonBoard fromDate={range.from} mode="staff" toDate={range.to} />
    </div>
  );
}
