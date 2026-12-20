import { LessonBoard } from "@/components/lesson-board";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateIST } from "@/lib/format";

export default function TodayPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        description={`${formatDateIST(new Date())} (IST) — mark lessons complete or no-show, roll back mistakes, record progress notes, or report a vehicle breakdown.`}
        title="Today's lessons"
      />
      <LessonBoard mode="instructor" />
    </div>
  );
}
