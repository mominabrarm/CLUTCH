"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { z } from "zod";
import {
  createVehicleCost,
  getAllowedVehicleStatusTargets,
  getAuthMe,
  getVehicleCosts,
  getVehicleRescueLessons,
  getVehicles,
  reportVehicleBreakdown,
  rescueVehicleLessons,
  updateVehicle,
  updateVehicleStatus,
  type AuthSession,
  type Lesson,
  type RescueLesson,
  type RescueResult,
  type Vehicle,
  type VehicleCost,
  type VehicleCostType,
  type VehicleStatus,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, type TableColumn } from "@/components/ui/table";
import { Toast } from "@/components/ui/toast";
import { useLiveEvents, type LiveEventType } from "@/lib/use-live-events";
import {
  buildWhatsAppUrl,
  formatDateIST,
  formatDateTimeIST,
  formatDateTimeInputIST,
  formatEnumLabel,
  formatRupees,
  formatTimeIST,
  formatVehicleLabel,
  toIstIsoFromDateTimeInput,
} from "@/lib/format";
import { positiveMoneySchema } from "@/lib/validation";

const VEHICLE_DETAIL_EVENT_TYPES: readonly LiveEventType[] = ["vehicle.status_changed"];

const editVehicleSchema = z.object({
  nickname: z.string().trim().min(1, "Enter a vehicle nickname.").max(40),
  makeModel: z.string().trim().max(80).optional(),
});

const costSchema = z.object({
  type: z.enum(["FUEL", "SERVICE", "INSURANCE", "REPAIR", "FINE"]),
  amount: positiveMoneySchema,
  occurredAt: z.string().min(1, "Choose date and time."),
  note: z.string().optional(),
});

export default function VehicleDetailPage() {
  const params = useParams<{ id: string }>();
  const vehicleId = params.id;

  const [session, setSession] = useState<AuthSession | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [costs, setCosts] = useState<VehicleCost[]>([]);
  const [totalCost, setTotalCost] = useState("0.00");
  const [affectedLessons, setAffectedLessons] = useState<Lesson[] | null>(null);
  const [rescueLessons, setRescueLessons] = useState<RescueLesson[]>([]);
  const [selectedRescueVehicle, setSelectedRescueVehicle] = useState<Record<string, string>>({});
  const [rescueResult, setRescueResult] = useState<RescueResult | null>(null);
  const [rescueBusyId, setRescueBusyId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editNickname, setEditNickname] = useState("");
  const [editMakeModel, setEditMakeModel] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [costType, setCostType] = useState<VehicleCostType>("FUEL");
  const [amount, setAmount] = useState("");
  const [occurredAt, setOccurredAt] = useState(formatDateTimeInputIST(new Date()));
  const [note, setNote] = useState("");
  const [tracedDriver, setTracedDriver] = useState<
    | {
        lessonId: string;
        instructorName: string;
        learnerName: string;
      }
    | null
    | undefined
  >(undefined);
  const [error, setError] = useState<string | null>(null);
  const [costError, setCostError] = useState<string | null>(null);
  const [amountFieldError, setAmountFieldError] = useState<string | undefined>(undefined);
  const [success, setSuccess] = useState<string | null>(null);

  const loadVehicle = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }
      const [sessionResult, vehiclesResult, costsResult] = await Promise.all([
        getAuthMe(),
        getVehicles(),
        getVehicleCosts(vehicleId),
      ]);
      if ("data" in sessionResult) setSession(sessionResult.data);
      if ("error" in vehiclesResult) {
        if (!silent) {
          setError(vehiclesResult.error.error.message);
          setVehicle(null);
        }
      } else {
        const found = vehiclesResult.data.items.find((item) => item.id === vehicleId) ?? null;
        setVehicle(found);
        const role = "data" in sessionResult ? sessionResult.data.role : null;
        if (found?.status === "BREAKDOWN" && (role === "OWNER" || role === "STAFF")) {
          const rescueRes = await getVehicleRescueLessons(vehicleId);
          if ("data" in rescueRes) {
            setRescueLessons(rescueRes.data.items);
            setSelectedRescueVehicle((prev) => {
              const next: Record<string, string> = {};
              for (const item of rescueRes.data.items) {
                const current = prev[item.id];
                const valid = current && item.freeVehicles.some((v) => v.id === current);
                next[item.id] = valid ? current : (item.freeVehicles[0]?.id ?? "");
              }
              return next;
            });
          }
        } else {
          setRescueLessons([]);
        }
      }
      if ("data" in costsResult) {
        setCosts(costsResult.data.items);
        setTotalCost(costsResult.data.total);
      }
      if (!silent) {
        setIsLoading(false);
      }
    },
    [vehicleId]
  );

  useEffect(() => {
    loadVehicle();
  }, [loadVehicle]);

  useLiveEvents(
    VEHICLE_DETAIL_EVENT_TYPES,
    (event) => {
      if (event.vehicleId && event.vehicleId !== vehicleId) return;
      loadVehicle(true);
    },
    () => {
      loadVehicle(true);
    }
  );

  async function handleStatusChange(nextStatus: VehicleStatus) {
    if (!vehicle) return;
    setError(null);
    setIsSaving(true);
    const result = await updateVehicleStatus(vehicle.id, { status: nextStatus });
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setSuccess(`Status changed to ${formatEnumLabel(nextStatus).toLowerCase()}.`);
    await loadVehicle();
  }

  async function handleBreakdown() {
    if (!vehicle) return;
    setError(null);
    setIsSaving(true);
    const result = await reportVehicleBreakdown(vehicle.id);
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setIsBreakdownOpen(false);
    setAffectedLessons(result.data.affectedLessons);
    setSuccess(`${result.data.vehicle.vehicleName} · Breakdown reported.`);
    await loadVehicle();
  }

  async function handleMoveSingleRescue(lesson: RescueLesson) {
    if (!vehicle) return;
    setError(null);
    setRescueResult(null);
    setRescueBusyId(lesson.id);
    const targetVehicleId = selectedRescueVehicle[lesson.id] || lesson.freeVehicles[0]?.id;
    const result = await rescueVehicleLessons(vehicle.id, {
      lessonId: lesson.id,
      targetVehicleId,
    });
    setRescueBusyId(null);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    const moved = result.data.moved[0];
    if (moved) {
      setSuccess(`Moved ${lesson.learnerName}'s lesson to ${moved.vehicleName}.`);
    }
    await loadVehicle(true);
  }

  async function handleMoveAllRescue() {
    if (!vehicle) return;
    setError(null);
    setRescueResult(null);
    setRescueBusyId("ALL");
    const result = await rescueVehicleLessons(vehicle.id, { moveAll: true });
    setRescueBusyId(null);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setRescueResult(result.data);
    if (result.data.moved.length > 0) {
      setSuccess(`Moved ${result.data.moved.length} lesson(s) to free vehicles.`);
    }
    await loadVehicle(true);
  }

  async function handleSaveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!vehicle) return;
    setEditError(null);
    const parsed = editVehicleSchema.safeParse({
      nickname: editNickname,
      makeModel: editMakeModel.trim() || undefined,
    });
    if (!parsed.success) {
      setEditError(parsed.error.issues[0]?.message ?? "Check vehicle details.");
      return;
    }
    setIsSaving(true);
    const result = await updateVehicle(vehicle.id, {
      nickname: parsed.data.nickname,
      makeModel: parsed.data.makeModel ?? null,
    });
    setIsSaving(false);
    if ("error" in result) {
      setEditError(result.error.error.message);
      return;
    }
    setVehicle(result.data);
    setIsEditOpen(false);
    setSuccess("Vehicle details updated.");
  }

  async function handleAddCost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!vehicle) return;
    setCostError(null);
    setAmountFieldError(undefined);
    setTracedDriver(undefined);
    const parsed = costSchema.safeParse({
      type: costType,
      amount,
      occurredAt,
      note: note.trim() || undefined,
    });
    if (!parsed.success) {
      const amountIssue = parsed.error.issues.find((issue) => issue.path[0] === "amount");
      if (amountIssue) setAmountFieldError(amountIssue.message);
      setCostError(parsed.error.issues[0]?.message ?? "Check cost details.");
      return;
    }

    setIsSaving(true);
    const result = await createVehicleCost(vehicle.id, {
      type: parsed.data.type,
      amount: parsed.data.amount,
      occurredAt: toIstIsoFromDateTimeInput(parsed.data.occurredAt),
      note: parsed.data.note,
    });
    setIsSaving(false);
    if ("error" in result) {
      setCostError(result.error.error.message);
      return;
    }
    if (parsed.data.type === "FINE") {
      setTracedDriver(result.data.traced ?? null);
    }
    setAmount("");
    setNote("");
    setSuccess("Vehicle cost recorded.");
    await loadVehicle();
  }

  const costColumns: TableColumn<VehicleCost>[] = [
    {
      key: "type",
      header: "Type",
      render: (cost) => (
        <Badge variant={cost.type === "FINE" ? "danger" : "neutral"}>
          {formatEnumLabel(cost.type)}
        </Badge>
      ),
    },
    {
      key: "occurred",
      header: "When (IST)",
      render: (cost) => <span className="tabular-nums">{formatDateTimeIST(cost.occurredAt)}</span>,
    },
    { key: "note", header: "Note", render: (cost) => cost.note ?? "—" },
    {
      key: "traced",
      header: "Fine trace",
      render: (cost) =>
        cost.tracedLessonId ? (
          <Badge variant="warning">Lesson {cost.tracedLessonId}</Badge>
        ) : (
          <span className="text-[#4B5563]">—</span>
        ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (cost) => <span className="font-medium">{formatRupees(cost.amount)}</span>,
    },
  ];

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Spinner label="Loading vehicle" />
      </div>
    );
  }

  if (!vehicle) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
        {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
        <EmptyState
          description="This vehicle record could not be found."
          title="Vehicle not found"
        />
      </div>
    );
  }

  const canManageFleet = session?.role === "OWNER" || session?.role === "STAFF";
  const allowedTargets = getAllowedVehicleStatusTargets(vehicle.status);

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              className="inline-flex min-h-11 items-center rounded-lg border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#374151] hover:bg-[#F8F9FB]"
              href="/vehicles"
            >
              All vehicles
            </Link>
            {canManageFleet ? (
              <Button
                onClick={() => {
                  setEditError(null);
                  setEditNickname(vehicle.nickname ?? "");
                  setEditMakeModel(vehicle.makeModel ?? "");
                  setIsEditOpen(true);
                }}
                variant="secondary"
              >
                Edit details
              </Button>
            ) : null}
            {canManageFleet
              ? allowedTargets.map((nextStatus) => (
                  <Button
                    isLoading={isSaving}
                    key={nextStatus}
                    onClick={() => handleStatusChange(nextStatus)}
                    variant="secondary"
                  >
                    {nextStatus === "IN_SERVICE" ? "Move to service" : "Mark available"}
                  </Button>
                ))
              : null}
            {vehicle.status !== "BREAKDOWN" ? (
              <Button onClick={() => setIsBreakdownOpen(true)} variant="danger">
                Report breakdown
              </Button>
            ) : null}
          </div>
        }
        description={`${vehicle.registration} · ${vehicle.type} · ${vehicle.isDualControl ? "Dual control" : "Standard"}`}
        title={formatVehicleLabel(vehicle.vehicleName, vehicle.makeModel)}
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      {vehicle.status === "BREAKDOWN" && canManageFleet ? (
        <Card className="border-l-4 border-l-amber-500 bg-amber-50/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-amber-950">Breakdown rescue</h2>
              <Badge variant="warning">{rescueLessons.length} future lesson(s)</Badge>
            </div>
            {rescueLessons.length > 0 ? (
              <Button
                isLoading={rescueBusyId === "ALL"}
                onClick={handleMoveAllRescue}
                size="small"
              >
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
                            onChange={(event) =>
                              setSelectedRescueVehicle((prev) => ({
                                ...prev,
                                [lesson.id]: event.target.value,
                              }))
                            }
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
                            onClick={() => handleMoveSingleRescue(lesson)}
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
      ) : null}

      {affectedLessons !== null && vehicle.status !== "BREAKDOWN" ? (
        <Card className="border-l-4 border-l-red-600 bg-red-50/60">
          <h2 className="text-base font-semibold text-red-900">Affected scheduled lessons</h2>
          {affectedLessons.length ? (
            <ul className="mt-3 divide-y divide-red-200 rounded-md border border-red-200 bg-white">
              {affectedLessons.map((lesson) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
                  key={lesson.id}
                >
                  <span className="font-medium text-[#111111] tabular-nums">
                    {formatDateTimeIST(lesson.startsAt)}
                  </span>
                  <span className="text-[#374151]">
                    {lesson.learnerName} · {lesson.instructorName}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-red-800">No future scheduled lessons affected.</p>
          )}
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Status</p>
          <div className="mt-2">
            <StatusBadge status={vehicle.status} />
          </div>
          <p className="mt-2 text-xs text-[#4B5563]">
            {vehicle.status === "BREAKDOWN"
              ? "Must pass through IN SERVICE before becoming AVAILABLE"
              : "Allowed transitions shown above"}
          </p>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Breakdowns</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#111111] tabular-nums">
            {vehicle.breakdownCount}
          </p>
          <p className="mt-1 text-xs text-[#4B5563]">
            {vehicle.hasOpenAlert ? "Open alert active" : "No open alert"}
          </p>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Insurance due</p>
          <p className="mt-1.5 text-base font-semibold text-[#111111] tabular-nums">
            {formatDateIST(vehicle.insuranceDueOn)}
          </p>
        </Card>
        <Card>
          <p className="text-[13px] font-medium text-[#4B5563]">Total recorded costs</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#111111] tabular-nums">
            {formatRupees(totalCost)}
          </p>
        </Card>
      </div>

      {canManageFleet ? (
        <Card>
          <h2 className="text-base font-semibold text-[#111111]">Record vehicle cost</h2>
          <form className="mt-4 space-y-4" onSubmit={handleAddCost}>
            {costError ? (
              <ErrorBanner message={costError} onDismiss={() => setCostError(null)} />
            ) : null}
            {tracedDriver !== undefined ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                {tracedDriver ? (
                  <span>
                    Fine traced to lesson{" "}
                    <strong className="tabular-nums">{tracedDriver.lessonId}</strong>: driven by{" "}
                    <strong>{tracedDriver.instructorName}</strong> with learner{" "}
                    <strong>{tracedDriver.learnerName}</strong>.
                  </span>
                ) : (
                  <span>
                    No lesson overlapped this fine timestamp on{" "}
                    {formatVehicleLabel(vehicle.vehicleName, vehicle.makeModel)}.
                  </span>
                )}
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Select
                label="Cost type"
                onChange={(event) => setCostType(event.target.value as VehicleCostType)}
                value={costType}
              >
                <option value="FUEL">Fuel</option>
                <option value="SERVICE">Service</option>
                <option value="INSURANCE">Insurance</option>
                <option value="REPAIR">Repair</option>
                <option value="FINE">Traffic fine</option>
              </Select>
              <Input
                error={amountFieldError}
                inputMode="decimal"
                label="Amount (INR)"
                onChange={(event) => setAmount(event.target.value)}
                placeholder="e.g. 1200.00"
                required
                type="text"
                value={amount}
              />
              <Input
                label="Occurred at (IST)"
                onChange={(event) => setOccurredAt(event.target.value)}
                required
                type="datetime-local"
                value={occurredAt}
              />
              <Input
                label="Note (optional)"
                onChange={(event) => setNote(event.target.value)}
                placeholder="Receipt or challan note"
                value={note}
              />
            </div>
            <div className="flex justify-end">
              <Button isLoading={isSaving} type="submit">
                Add cost
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#111111]">Cost log</h2>
          <span className="text-sm font-semibold text-[#111111] tabular-nums">
            Total {formatRupees(totalCost)}
          </span>
        </div>
        {costs.length ? (
          <>
            <div className="mt-4 hidden md:block">
              <Table columns={costColumns} getRowKey={(cost) => cost.id} rows={costs} />
            </div>
            <ul className="mt-4 space-y-3 md:hidden">
              {costs.map((cost) => (
                <li className="rounded-lg border border-[#E5E7EB] p-3" key={cost.id}>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={cost.type === "FINE" ? "danger" : "neutral"}>
                      {formatEnumLabel(cost.type)}
                    </Badge>
                    <span className="font-semibold text-[#111111] tabular-nums">
                      {formatRupees(cost.amount)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#4B5563] tabular-nums">
                    {formatDateTimeIST(cost.occurredAt)}
                  </p>
                  {cost.note ? <p className="mt-1 text-xs text-[#111827]">{cost.note}</p> : null}
                  {cost.tracedLessonId ? (
                    <p className="mt-1 text-xs font-medium text-amber-800">
                      Traced lesson: {cost.tracedLessonId}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="mt-4">
            <EmptyState
              description="Fuel, service, insurance, repair, and fine entries will appear here."
              title="No costs recorded"
            />
          </div>
        )}
      </Card>

      <Modal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} title="Edit vehicle details">
        <form className="space-y-4" onSubmit={handleSaveDetails}>
          {editError ? (
            <ErrorBanner message={editError} onDismiss={() => setEditError(null)} />
          ) : null}
          <Input
            label="Nickname"
            onChange={(event) => setEditNickname(event.target.value)}
            placeholder="e.g. Car 7"
            required
            value={editNickname}
          />
          <Input
            label="Make / model (optional)"
            onChange={(event) => setEditMakeModel(event.target.value)}
            placeholder="e.g. Tata Tiago"
            value={editMakeModel}
          />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setIsEditOpen(false)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              Save details
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        confirmLabel="Report breakdown"
        description="Marks this vehicle as BREAKDOWN and lists any future scheduled lessons that must be moved."
        isDestructive
        isLoading={isSaving}
        isOpen={isBreakdownOpen}
        onCancel={() => setIsBreakdownOpen(false)}
        onConfirm={handleBreakdown}
        title={`Report ${vehicle.vehicleName} breakdown?`}
      />
    </div>
  );
}
