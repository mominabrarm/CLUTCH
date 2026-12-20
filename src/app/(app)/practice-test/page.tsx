"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import {
  getPracticeAttempts,
  getPracticeQuestions,
  submitPracticeAttempt,
  type GradedPracticeResult,
  type PracticeAttempt,
  type PracticeQuestion,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { Toast } from "@/components/ui/toast";
import { formatDateTimeIST } from "@/lib/format";

export default function PracticeTestPage() {
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [attempts, setAttempts] = useState<PracticeAttempt[]>([]);
  const [readyForLlTest, setReadyForLlTest] = useState(false);
  const [passMark, setPassMark] = useState(9);
  const [readyMark, setReadyMark] = useState(12);
  const [latestResult, setLatestResult] = useState<{
    attempt: PracticeAttempt;
    results: GradedPracticeResult[];
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isQuizActive, setIsQuizActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const result = await getPracticeAttempts();
    if ("error" in result) {
      setError(result.error.error.message);
    } else {
      setAttempts(result.data.items);
      setReadyForLlTest(result.data.readyForLlTest);
      setPassMark(result.data.passMark);
      setReadyMark(result.data.readyMark);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function handleStartTest() {
    setError(null);
    setSuccess(null);
    setLatestResult(null);
    setSelected({});
    setIsLoading(true);
    const result = await getPracticeQuestions();
    setIsLoading(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setQuestions(result.data.questions);
    setPassMark(result.data.passMark);
    setReadyMark(result.data.readyMark);
    setIsQuizActive(true);
  }

  async function handleSubmitTest() {
    setError(null);
    const missing = questions.find((q) => selected[q.id] === undefined);
    if (missing) {
      setError("Please answer all 15 questions before submitting.");
      return;
    }
    const answers = questions.map((q) => ({
      questionId: q.id,
      selectedIndex: selected[q.id] ?? 0,
    }));
    setIsSubmitting(true);
    const result = await submitPracticeAttempt(answers);
    setIsSubmitting(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setLatestResult({
      attempt: result.data.attempt,
      results: result.data.results,
    });
    setReadyForLlTest(result.data.readyForLlTest);
    setIsQuizActive(false);
    setSuccess(
      result.data.attempt.passed
        ? `Passed! You scored ${result.data.attempt.score}/${result.data.attempt.total}.`
        : `You scored ${result.data.attempt.score}/${result.data.attempt.total}. Pass mark is ${passMark}/${result.data.attempt.total}.`
    );
    await loadHistory();
  }

  const answeredCount = Object.keys(selected).length;

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={
          !isQuizActive ? (
            <Button onClick={handleStartTest}>
              {attempts.length ? "Take another test" : "Start practice test"}
            </Button>
          ) : undefined
        }
        description={`15 random road-sign and traffic-rule questions. Pass mark ${passMark}/15; score ${readyMark}/15 on your last 2 attempts to be ready for the LL test.`}
        title="Practice test"
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} tone="warning" /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      <div className="clutch-stagger grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">LL test readiness</p>
          <div className="mt-2">
            <Badge variant={readyForLlTest ? "success" : "neutral"}>
              {readyForLlTest ? "Ready for LL test" : "Keep practising"}
            </Badge>
          </div>
          <p className="mt-1.5 text-xs text-[#4B5563]">Last 2 attempts ≥ {readyMark}/15</p>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Attempts taken</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#111111] tabular-nums">
            {attempts.length}
          </p>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Best score</p>
          {attempts.length ? (
            <p className="mt-1.5 text-2xl font-semibold text-[#111111] tabular-nums">
              {`${Math.max(...attempts.map((item) => item.score))}/${attempts[0]?.total ?? 15}`}
            </p>
          ) : (
            <p className="mt-2 text-sm font-medium text-[#4B5563]">No attempts yet</p>
          )}
        </Card>
      </div>

      {isLoading ? (
        <div className="flex min-h-48 items-center justify-center">
          <Spinner label="Loading practice test" />
        </div>
      ) : isQuizActive ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-white px-4 py-3 text-sm">
            <span className="font-medium text-[#111111] tabular-nums">
              Answered {answeredCount} of {questions.length}
            </span>
            <Button onClick={() => setIsQuizActive(false)} size="small" variant="ghost">
              Cancel
            </Button>
          </div>

          {questions.map((question, idx) => (
            <Card className="space-y-3" key={question.id}>
              <p className="text-sm font-semibold text-[#111111]">
                {idx + 1}. {question.question}
              </p>
              <div className="space-y-2">
                {question.options.map((option, optionIdx) => {
                  const isChecked = selected[question.id] === optionIdx;
                  return (
                    <label
                      className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors ${
                        isChecked
                          ? "border-[#E45732] bg-[#FDF2EE] text-[#111111]"
                          : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F8F9FB]"
                      }`}
                      key={optionIdx}
                    >
                      <input
                        checked={isChecked}
                        className="size-4 accent-primary"
                        name={question.id}
                        onChange={() =>
                          setSelected((current) => ({ ...current, [question.id]: optionIdx }))
                        }
                        type="radio"
                      />
                      <span>{option}</span>
                    </label>
                  );
                })}
              </div>
            </Card>
          ))}

          <div className="flex justify-end gap-2">
            <Button onClick={() => setIsQuizActive(false)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSubmitting} onClick={handleSubmitTest}>
              Submit answers
            </Button>
          </div>
        </div>
      ) : latestResult ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#111111]">
                Result: {latestResult.attempt.score}/{latestResult.attempt.total}
              </h2>
              <p className="text-xs text-[#4B5563]">
                Pass mark is {passMark}/{latestResult.attempt.total}.
              </p>
            </div>
            <Badge variant={latestResult.attempt.passed ? "success" : "warning"}>
              {latestResult.attempt.passed ? "Passed" : "Needs more practice"}
            </Badge>
          </div>

          <ul className="divide-y divide-[#E5E7EB]">
            {latestResult.results.map((item, idx) => (
              <li className="space-y-1.5 py-3" key={item.questionId}>
                <div className="flex items-start gap-2">
                  {item.isCorrect ? (
                    <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-green-700" />
                  ) : (
                    <XCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111111]">
                      {idx + 1}. {item.question}
                    </p>
                    <p className="mt-0.5 text-xs text-[#374151]">
                      Your answer: {item.options[item.selectedIndex]}
                      {!item.isCorrect ? (
                        <span className="ml-2 font-semibold text-green-800">
                          Correct: {item.options[item.correctIndex]}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1 text-xs text-[#4B5563]">{item.explanation}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card>
        <h2 className="text-base font-semibold text-[#111111]">Score history</h2>
        {attempts.length ? (
          <ul className="mt-3 divide-y divide-[#E5E7EB]">
            {attempts.map((attempt) => (
              <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={attempt.id}>
                <time className="text-sm text-[#374151] tabular-nums">
                  {formatDateTimeIST(attempt.createdAt)}
                </time>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#111111] tabular-nums">
                    {attempt.score}/{attempt.total}
                  </span>
                  <Badge variant={attempt.passed ? "success" : "warning"}>
                    {attempt.passed ? "Pass" : "Below pass"}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4">
            <EmptyState
              description="Take your first 15-question mock test to prepare for the learner's licence exam."
              title="No practice attempts yet"
            />
          </div>
        )}
      </Card>
    </div>
  );
}
