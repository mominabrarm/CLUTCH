"use client";

import type { RescueLesson, RescueResult, Vehicle } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  buildWhatsAppUrl,
  formatDateTimeIST,
  formatTimeIST,
  formatVehicleLabel,
} from "@/lib/format";

type BreakdownRescueCardProps = {
  vehicle: Vehicle;
  rescueLessons: RescueLesson[];
  selectedRescueVehicle: Record<string, string>;
  rescueResult: RescueResult | null;
  rescueBusyId: string | null;
  onSelectVehicle: (lessonId: string, vehicleId: string) => void;
  onMoveSingle: (lesson: RescueLesson) => void;
  onMoveAll: () => void;
};

export function BreakdownRescueCard({
  vehicle,
  rescueLessons,
  selectedRescueVehicle,
  rescueResult,
  rescueBusyId,
  onSelectVehicle,
  onMoveSingle,
  onMoveAll,
}: BreakdownRescueCardProps) {
  return (
    <Card className="border-l-4 border-l-amber-500 bg-amber-50/60">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-amber-950">Breakdown rescue</h2>
          <Badge variant="warning">{rescueLessons.length} future lesson(s)</Badge>
        </div>
        {rescueLessons.length > 0 ? (
          <Button isLoading={rescueBusyId === "ALL"} onClick={onMoveAll} size="small">
            Move all
          </Button>
        ) : null}
      </div>

      {rescueResult ? (
        <div className="mt-3 space-y-2 rounded-lg border border-amber-200 bg-white p-3 text-sm">
          <p className="font-medium text-[#111111]">
            Moved {rescueResult.moved.length} lesson(s)
            {rescueResult.failed.length > 0
              ? ` · ${rescueResult.failed.length} could not be moved`
              : " — all future lessons rescued."}
          </p>
          {rescueResult.failed.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-xs text-amber-900">
              {rescueResult.failed.map((item) => (
                <li key={item.lessonId}>
                  <span className="font-medium">{item.learnerName}</span> (
                  {formatDateTimeIST(item.startsAt)}): {item.reason}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {rescueLessons.length > 0 ? (
        <ul className="mt-3 divide-y divide-amber-200 rounded-lg border border-amber-200 bg-white">
          {rescueLessons.map((lesson) => {
            const chosen = lesson.freeVehicles.find(
              (v) => v.id === (selectedRescueVehicle[lesson.id] ?? lesson.freeVehicles[0]?.id)
            );
            const message = `Hi ${lesson.learnerName}, ${vehicle.vehicleName} is out for repair. Your driving lesson on ${formatDateTimeIST(lesson.startsAt)} with ${lesson.instructorName}${chosen ? ` is being moved to ${formatVehicleLabel(chosen.vehicleName, chosen.makeModel)} (${chosen.registration})` : " needs a quick vehicle update"}. Please confirm if you have any questions.`;
            return (
              <li
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                key={lesson.id}
              >
                <div>
                  <p className="text-sm font-semibold text-[#111111] tabular-nums">
                    {formatDateTimeIST(lesson.startsAt)} – {formatTimeIST(lesson.endsAt)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#4B5563]">
                    {lesson.learnerName} · {lesson.instructorName}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {lesson.freeVehicles.length > 0 ? (
                    <>
                      <select
                        aria-label={`Free vehicle for ${lesson.learnerName}`}
                        className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#111827]"
                        onChange={(event) => onSelectVehicle(lesson.id, event.target.value)}
                        value={selectedRescueVehicle[lesson.id] ?? lesson.freeVehicles[0]?.id ?? ""}
                      >
                        {lesson.freeVehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {formatVehicleLabel(v.vehicleName, v.makeModel)} ({v.registration})
                          </option>
                        ))}
                      </select>
                      <Button
                        isLoading={rescueBusyId === lesson.id}
                        onClick={() => onMoveSingle(lesson)}
                        size="small"
                      >
                        {vehicle.type === "CAR" ? "Move to a free car" : "Move to a free scooter"}
                      </Button>
                    </>
                  ) : (
                    <Badge variant="warning">
                      No free {vehicle.type === "CAR" ? "car" : "scooter"} at this time
                    </Badge>
                  )}
                  <a
                    className="inline-flex min-h-9 items-center rounded-lg border border-green-300 bg-green-50 px-3 text-xs font-medium text-green-900 hover:bg-green-100"
                    href={buildWhatsAppUrl(lesson.learnerPhone, message)}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    Tell learner on WhatsApp
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-amber-900">
          No future scheduled lessons remain on {vehicle.vehicleName}.
        </p>
      )}
    </Card>
  );
}
