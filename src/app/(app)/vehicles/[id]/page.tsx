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
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Toast } from "@/components/ui/toast";
import { useLiveEvents, type LiveEventType } from "@/lib/use-live-events";
import {
  formatDateIST,
  formatDateTimeIST,
  formatDateTimeInputIST,
  formatEnumLabel,
  formatRupees,
  formatVehicleLabel,
  toIstIsoFromDateTimeInput,
} from "@/lib/format";
import { positiveMoneySchema } from "@/lib/validation";
import { BreakdownRescueCard } from "./breakdown-rescue-card";
import { VehicleCostsSection } from "./vehicle-costs-section";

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
        description={`${vehicle.registration} · ${formatEnumLabel(vehicle.type)} · ${vehicle.isDualControl ? "Dual control" : "Standard"}`}
        title={formatVehicleLabel(vehicle.vehicleName, vehicle.makeModel)}
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      {vehicle.status === "BREAKDOWN" && canManageFleet ? (
        <BreakdownRescueCard
          onMoveAll={handleMoveAllRescue}
          onMoveSingle={handleMoveSingleRescue}
          onSelectVehicle={(lessonId, nextVehicleId) =>
            setSelectedRescueVehicle((prev) => ({ ...prev, [lessonId]: nextVehicleId }))
          }
          rescueBusyId={rescueBusyId}
          rescueLessons={rescueLessons}
          rescueResult={rescueResult}
          selectedRescueVehicle={selectedRescueVehicle}
          vehicle={vehicle}
        />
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
              ? "Must pass through In service before becoming Available"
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

      <VehicleCostsSection
        amount={amount}
        amountFieldError={amountFieldError}
        canManageFleet={canManageFleet}
        costError={costError}
        costs={costs}
        costType={costType}
        isSaving={isSaving}
        note={note}
        occurredAt={occurredAt}
        onAmountChange={setAmount}
        onCostTypeChange={setCostType}
        onDismissError={() => setCostError(null)}
        onNoteChange={setNote}
        onOccurredAtChange={setOccurredAt}
        onSubmit={handleAddCost}
        totalCost={totalCost}
        tracedDriver={tracedDriver}
        vehicle={vehicle}
      />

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
        description="Marks this vehicle as Breakdown and lists any future scheduled lessons that must be moved."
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
