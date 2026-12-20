"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  getPublicSchoolProfile,
  getSharedProgress,
  type PublicLearnerProgress,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { formatDateTimeIST } from "@/lib/format";

export default function SharedProgressPage() {
  const params = useParams<{ token: string }>();
  const [schoolName, setSchoolName] = useState("Driving school");
  const [progress, setProgress] = useState<PublicLearnerProgress | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadProgress() {
      const [result, schoolResult] = await Promise.all([
        getSharedProgress(params.token),
        getPublicSchoolProfile(),
      ]);
      if (!isMounted) return;
      if ("data" in schoolResult) {
        setSchoolName(schoolResult.data.name);
      }
      if ("error" in result) {
        setError(result.error.error.message);
      } else {
        setProgress(result.data);
      }
      setIsLoading(false);
    }

    loadProgress();
    return () => {
      isMounted = false;
    };
  }, [params.token]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8F9FB]">
        <Spinner label="Loading shared progress" />
      </main>
    );
  }

  if (error || !progress) {
    return (
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        <PageHeader description={schoolName} title="Learner progress" />
        {error ? <ErrorBanner message={error} title="Progress link unavailable" /> : null}
        <EmptyState
          description="Ask the learner or school for a current share link."
          title="Link unavailable"
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
      <PageHeader
        description={`${schoolName} · Read-only learner progress`}
        title={progress.learnerName}
      />
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {progress.courseName ? (
              <h2 className="text-base font-semibold text-[#111111]">{progress.courseName}</h2>
            ) : null}
            {progress.lessonCount > 0 ? (
              <p className="mt-1.5 text-sm text-[#4B5563] tabular-nums">
                Lesson {progress.lessonsDone} of {progress.lessonCount} completed
              </p>
            ) : (
              <p className="mt-1.5 text-sm text-[#4B5563]">No course progress available.</p>
            )}
          </div>
          <Badge variant={progress.isReady ? "success" : "neutral"}>
            {progress.isReady ? "Ready for test" : "Not ready"}
          </Badge>
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-[#111111]">Progress notes</h2>
        {progress.notes.length ? (
          <ul className="mt-3 divide-y divide-[#E5E7EB]">
            {progress.notes.map((note, index) => (
              <li className="py-4" key={`${note.date}-${index}`}>
                <div className="flex items-center justify-between gap-3">
                  <time className="text-xs text-[#4B5563] tabular-nums">
                    {formatDateTimeIST(note.date)}
                  </time>
                  <Badge variant="primary">Rating {note.rating}/5</Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {note.skills.map((skill) => (
                    <Badge key={skill} variant="neutral">
                      {skill}
                    </Badge>
                  ))}
                </div>
                {note.comment ? (
                  <p className="mt-2 text-sm text-[#111827]">{note.comment}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4">
            <EmptyState
              description="Instructor notes will appear here after lessons."
              title="No notes yet"
            />
          </div>
        )}
      </Card>
    </main>
  );
}
