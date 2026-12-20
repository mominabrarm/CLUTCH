"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getPublicSchoolProfile,
  getTomorrowReminders,
  markLessonReminded,
  type TomorrowReminderItem,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { Toast } from "@/components/ui/toast";
import {
  buildWhatsAppUrl,
  formatDateIST,
  formatDateTimeIST,
  formatTimeIST,
  formatVehicleLabel,
} from "@/lib/format";

export default function RemindersPage() {
  const [schoolName, setSchoolName] = useState("FirstGear Driving School");
  const [targetDate, setTargetDate] = useState<string | null>(null);
  const [items, setItems] = useState<TomorrowReminderItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadReminders = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const [remResult, schoolResult] = await Promise.all([
      getTomorrowReminders(),
      getPublicSchoolProfile(),
    ]);
    if ("data" in schoolResult) setSchoolName(schoolResult.data.name);
    if ("error" in remResult) {
      setError(remResult.error.error.message);
      setItems([]);
    } else {
      setTargetDate(remResult.data.date);
      setItems(remResult.data.items);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadReminders();
  }, [loadReminders]);

  async function handleToggleReminded(item: TomorrowReminderItem, nextValue: boolean) {
    setError(null);
    setBusyId(item.id);
    const result = await markLessonReminded(item.id, nextValue);
    setBusyId(null);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id ? { ...entry, remindedAt: result.data.remindedAt } : entry
      )
    );
    setSuccess(
      nextValue
        ? `Marked ${item.learnerName} as reminded.`
        : `Cleared reminder tick for ${item.learnerName}.`
    );
  }

  const remindedCount = items.filter((item) => Boolean(item.remindedAt)).length;

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        description={
          targetDate
            ? `Lessons scheduled for ${formatDateIST(targetDate)} (IST). ${remindedCount} of ${items.length} reminded.`
            : "Send WhatsApp reminders for tomorrow's scheduled lessons and tick them off."
        }
        title="Tomorrow's reminders"
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      {isLoading ? (
        <div className="flex min-h-48 items-center justify-center">
          <Spinner label="Loading tomorrow's lessons" />
        </div>
      ) : items.length ? (
        <ul className="space-y-3">
          {items.map((item) => {
            const isReminded = Boolean(item.remindedAt);
            const message = `Hi ${item.learnerName}, friendly reminder from ${schoolName}: your driving lesson is tomorrow, ${formatDateIST(item.startsAt)}, from ${formatTimeIST(item.startsAt)} to ${formatTimeIST(item.endsAt)} with ${item.instructorName} in ${formatVehicleLabel(item.vehicleName, item.makeModel)} (${item.vehicleRegistration})${item.pickupAddress ? `. Pickup: ${item.pickupAddress}` : ""}. Please let us know if you need any help!`;
            return (
              <li key={item.id}>
                <Card
                  className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
                    isReminded ? "bg-slate-50/70" : ""
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900 tabular-nums">
                        {formatTimeIST(item.startsAt)} – {formatTimeIST(item.endsAt)} ·{" "}
                        {item.learnerName}
                      </p>
                      <Badge variant={isReminded ? "success" : "warning"}>
                        {isReminded ? "Reminded" : "Pending"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {item.learnerPhone} · {item.instructorName} ·{" "}
                      {formatVehicleLabel(item.vehicleName, item.makeModel)} (
                      {item.vehicleRegistration})
                    </p>
                    {item.pickupAddress ? (
                      <p className="mt-0.5 text-xs text-slate-600">Pickup: {item.pickupAddress}</p>
                    ) : null}
                    {item.remindedAt ? (
                      <p className="mt-1 text-[11px] text-emerald-700 tabular-nums">
                        Reminded at {formatDateTimeIST(item.remindedAt)}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      className="inline-flex min-h-10 items-center rounded-lg border border-green-300 bg-green-50 px-3.5 text-xs font-medium text-green-900 hover:bg-green-100"
                      href={buildWhatsAppUrl(item.learnerPhone, message)}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Send WhatsApp reminder
                    </a>
                    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800">
                      <input
                        checked={isReminded}
                        className="size-4 accent-primary"
                        disabled={busyId === item.id}
                        onChange={(event) => handleToggleReminded(item, event.target.checked)}
                        type="checkbox"
                      />
                      Mark reminded
                    </label>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          description="No lessons are scheduled for tomorrow."
          title="Nothing to remind"
        />
      )}
    </div>
  );
}
