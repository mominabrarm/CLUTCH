"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { z } from "zod";
import {
  createVehicle,
  getAllowedVehicleStatusTargets,
  getAuthMe,
  getVehicles,
  reportVehicleBreakdown,
  updateVehicleStatus,
  type AuthSession,
  type Lesson,
  type Vehicle,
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
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, type TableColumn } from "@/components/ui/table";
import { Toast } from "@/components/ui/toast";
import { useLiveEvents, type LiveEventType } from "@/lib/use-live-events";
import {
  formatDateIST,
  formatDateTimeIST,
  formatEnumLabel,
  formatVehicleLabel,
  toIstIsoFromDateInput,
} from "@/lib/format";
import { indianPlateSchema, normalizePlateInput, validDateInputSchema } from "@/lib/validation";

const VEHICLES_EVENT_TYPES: readonly LiveEventType[] = ["vehicle.status_changed"];

const vehicleSchema = z.object({
  registration: indianPlateSchema,
  nickname: z.string().trim().min(1, "Enter a vehicle nickname.").max(40),
  makeModel: z.string().trim().max(80).optional(),
  type: z.enum(["CAR", "SCOOTER"]),
  isDualControl: z.boolean(),
  insuranceDueOn: validDateInputSchema,
  serviceDueOn: validDateInputSchema,
});

type VehicleFieldErrors = {
  registration?: string;
  nickname?: string;
  insuranceDueOn?: string;
  serviceDueOn?: string;
};

export default function VehiclesPage() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isReporting, setIsReporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [target, setTarget] = useState<Vehicle | null>(null);
  const [affectedLessons, setAffectedLessons] = useState<Lesson[] | null>(null);
  const [breakdownVehicleName, setBreakdownVehicleName] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [registration, setRegistration] = useState("");
  const [nickname, setNickname] = useState("");
  const [makeModel, setMakeModel] = useState("");
  const [type, setType] = useState<"CAR" | "SCOOTER">("CAR");
  const [isDualControl, setIsDualControl] = useState(true);
  const [insuranceDueOn, setInsuranceDueOn] = useState("");
  const [serviceDueOn, setServiceDueOn] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [createFieldErrors, setCreateFieldErrors] = useState<VehicleFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadVehicles = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
      setError(null);
    }
    const [sessionResult, vehiclesResult] = await Promise.all([getAuthMe(), getVehicles()]);
    if ("data" in sessionResult) setSession(sessionResult.data);
    if ("error" in vehiclesResult) {
      if (!silent) {
        setError(vehiclesResult.error.error.message);
        setVehicles([]);
      }
    } else {
      setVehicles(vehiclesResult.data.items);
    }
    if (!silent) {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVehicles();
  }, [loadVehicles, refreshKey]);

  useLiveEvents(
    VEHICLES_EVENT_TYPES,
    () => {
      loadVehicles(true);
    },
    () => {
      loadVehicles(true);
    }
  );

  async function handleReportBreakdown() {
    if (!target) return;
    setError(null);
    setIsReporting(true);
    const result = await reportVehicleBreakdown(target.id);
    setIsReporting(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }

    setTarget(null);
    setBreakdownVehicleName(
      formatVehicleLabel(result.data.vehicle.vehicleName, result.data.vehicle.makeModel)
    );
    setAffectedLessons(result.data.affectedLessons);
    setSuccess(`${result.data.vehicle.vehicleName} · Breakdown reported.`);
    setRefreshKey((value) => value + 1);
  }

  async function handleStatusTransition(vehicle: Vehicle, nextStatus: VehicleStatus) {
    setError(null);
    setIsSaving(true);
    const result = await updateVehicleStatus(vehicle.id, { status: nextStatus });
    setIsSaving(false);
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    setSuccess(`${vehicle.vehicleName} moved to ${formatEnumLabel(nextStatus).toLowerCase()}.`);
    setRefreshKey((value) => value + 1);
  }

  async function handleCreateVehicle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setCreateFieldErrors({});
    const parsed = vehicleSchema.safeParse({
      registration,
      nickname,
      makeModel: makeModel.trim() || undefined,
      type,
      isDualControl,
      insuranceDueOn,
      serviceDueOn,
    });
    if (!parsed.success) {
      const nextErrors: VehicleFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof VehicleFieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setCreateFieldErrors(nextErrors);
      setCreateError(parsed.error.issues[0]?.message ?? "Check vehicle details.");
      return;
    }
    setIsSaving(true);
    const result = await createVehicle({
      registration: parsed.data.registration,
      nickname: parsed.data.nickname,
      makeModel: parsed.data.makeModel,
      type: parsed.data.type,
      isDualControl: parsed.data.isDualControl,
      insuranceDueOn: toIstIsoFromDateInput(parsed.data.insuranceDueOn),
      serviceDueOn: toIstIsoFromDateInput(parsed.data.serviceDueOn),
    });
    setIsSaving(false);
    if ("error" in result) {
      setCreateError(result.error.error.message);
      return;
    }
    setIsCreateOpen(false);
    setRegistration("");
    setNickname("");
    setMakeModel("");
    setInsuranceDueOn("");
    setServiceDueOn("");
    setSuccess("Vehicle added to fleet.");
    setRefreshKey((value) => value + 1);
  }

  const canChangeStatus = session?.role === "OWNER" || session?.role === "STAFF";
  const isOwner = session?.role === "OWNER";

  const columns: TableColumn<Vehicle>[] = [
    {
      key: "vehicle",
      header: "Vehicle",
      render: (vehicle) => (
        <div>
          <Link
            className="font-medium text-[#E45732] hover:underline"
            href={`/vehicles/${vehicle.id}`}
          >
            {formatVehicleLabel(vehicle.vehicleName, vehicle.makeModel)}
          </Link>
          <p className="text-xs text-[#4B5563] tabular-nums">
            {vehicle.registration} · {formatEnumLabel(vehicle.type)} ·{" "}
            {vehicle.isDualControl ? "Dual control" : "Standard"}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (vehicle) => <StatusBadge status={vehicle.status} />,
    },
    {
      key: "insurance",
      header: "Insurance due",
      render: (vehicle) => (
        <span className="tabular-nums">{formatDateIST(vehicle.insuranceDueOn)}</span>
      ),
    },
    {
      key: "service",
      header: "Service due",
      render: (vehicle) => (
        <span className="tabular-nums">{formatDateIST(vehicle.serviceDueOn)}</span>
      ),
    },
    {
      key: "breakdowns",
      header: "Breakdowns",
      align: "right",
      render: (vehicle) => vehicle.breakdownCount,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (vehicle) => (
        <div className="flex justify-end gap-2">
          <Link
            className="inline-flex min-h-9 items-center rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#374151] hover:bg-[#F8F9FB]"
            href={`/vehicles/${vehicle.id}`}
          >
            Details & costs
          </Link>
          {canChangeStatus
            ? getAllowedVehicleStatusTargets(vehicle.status).map((nextStatus) => (
                <Button
                  isLoading={isSaving}
                  key={nextStatus}
                  onClick={() => handleStatusTransition(vehicle, nextStatus)}
                  size="small"
                  variant="secondary"
                >
                  {nextStatus === "IN_SERVICE" ? "Move to service" : "Mark available"}
                </Button>
              ))
            : null}
          {vehicle.status !== "BREAKDOWN" ? (
            <Button onClick={() => setTarget(vehicle)} size="small" variant="danger">
              Report breakdown
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        action={
          isOwner ? (
            <Button
              onClick={() => {
                setCreateError(null);
                setIsCreateOpen(true);
              }}
            >
              Add vehicle
            </Button>
          ) : undefined
        }
        description="Fleet status, due dates, breakdown counts, and vehicle costs."
        title="Vehicles"
      />
      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
      {success ? (
        <Toast message={success} onDismiss={() => setSuccess(null)} variant="success" />
      ) : null}

      {affectedLessons !== null ? (
        <Card className="border-l-4 border-l-red-600 bg-red-50/60">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-red-900">
                {breakdownVehicleName} · Affected scheduled lessons
              </h2>
              <p className="mt-1 text-sm text-red-800">
                {affectedLessons.length
                  ? `${affectedLessons.length} future scheduled lesson(s) need to be moved to another vehicle:`
                  : "No future scheduled lessons are affected."}
              </p>
            </div>
            <Button onClick={() => setAffectedLessons(null)} size="small" variant="ghost">
              Dismiss
            </Button>
          </div>
          {affectedLessons.length ? (
            <ul className="mt-3 divide-y divide-red-200 rounded-md border border-red-200 bg-white">
              {affectedLessons.map((lesson) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm text-[#111111]"
                  key={lesson.id}
                >
                  <span className="font-medium tabular-nums">
                    {formatDateTimeIST(lesson.startsAt)}
                  </span>
                  <span>
                    {lesson.learnerName} · {lesson.instructorName}
                  </span>
                  <Link
                    className="text-xs font-medium text-[#E45732] hover:underline"
                    href="/booking"
                  >
                    Reassign in Booking
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}

      {isLoading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner label="Loading vehicles" />
        </div>
      ) : vehicles.length ? (
        <>
          <div className="hidden lg:block">
            <Table columns={columns} getRowKey={(vehicle) => vehicle.id} rows={vehicles} />
          </div>
          <ul className="space-y-3 lg:hidden">
            {vehicles.map((vehicle) => (
              <li key={vehicle.id}>
                <Card className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        className="font-semibold text-[#E45732] hover:underline"
                        href={`/vehicles/${vehicle.id}`}
                      >
                        {formatVehicleLabel(vehicle.vehicleName, vehicle.makeModel)}
                      </Link>
                      <p className="mt-0.5 text-xs text-[#4B5563] tabular-nums">
                        {vehicle.registration} · {formatEnumLabel(vehicle.type)} ·{" "}
                        {vehicle.isDualControl ? "Dual control" : "Standard"}
                      </p>
                    </div>
                    <StatusBadge status={vehicle.status} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-[#4B5563] tabular-nums">
                    <span>Insurance: {formatDateIST(vehicle.insuranceDueOn)}</span>
                    <span>Service: {formatDateIST(vehicle.serviceDueOn)}</span>
                    <span>Breakdowns: {vehicle.breakdownCount}</span>
                    <span>{vehicle.hasOpenAlert ? "Alert open" : "No open alert"}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      className="inline-flex min-h-11 items-center rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#374151] hover:bg-[#F8F9FB]"
                      href={`/vehicles/${vehicle.id}`}
                    >
                      Details & costs
                    </Link>
                    {canChangeStatus
                      ? getAllowedVehicleStatusTargets(vehicle.status).map((nextStatus) => (
                          <Button
                            isLoading={isSaving}
                            key={nextStatus}
                            onClick={() => handleStatusTransition(vehicle, nextStatus)}
                            size="small"
                            variant="secondary"
                          >
                            {nextStatus === "IN_SERVICE" ? "Move to service" : "Mark available"}
                          </Button>
                        ))
                      : null}
                    {vehicle.status !== "BREAKDOWN" ? (
                      <Button onClick={() => setTarget(vehicle)} size="small" variant="danger">
                        Report breakdown
                      </Button>
                    ) : null}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          description="Vehicles added to the fleet will appear here."
          title="No vehicles"
        />
      )}

      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Add vehicle">
        <form className="space-y-4" noValidate onSubmit={handleCreateVehicle}>
          {createError ? (
            <ErrorBanner message={createError} onDismiss={() => setCreateError(null)} />
          ) : null}
          <Input
            error={createFieldErrors.nickname}
            label="Nickname"
            onChange={(event) => setNickname(event.target.value)}
            placeholder="e.g. Car 13"
            required
            value={nickname}
          />
          <Input
            label="Make / model (optional)"
            onChange={(event) => setMakeModel(event.target.value)}
            placeholder="e.g. Maruti Swift Dzire"
            value={makeModel}
          />
          <Input
            error={createFieldErrors.registration}
            hint="Indian number plate, e.g. MH12FG0107"
            label="Registration"
            onChange={(event) => setRegistration(normalizePlateInput(event.target.value))}
            placeholder="e.g. MH12FG0107"
            required
            value={registration}
          />
          <Select
            label="Type"
            onChange={(event) => setType(event.target.value as "CAR" | "SCOOTER")}
            value={type}
          >
            <option value="CAR">Car</option>
            <option value="SCOOTER">Scooter</option>
          </Select>
          <Input
            error={createFieldErrors.insuranceDueOn}
            label="Insurance due date"
            onChange={(event) => setInsuranceDueOn(event.target.value)}
            required
            type="date"
            value={insuranceDueOn}
          />
          <Input
            error={createFieldErrors.serviceDueOn}
            label="Service due date"
            onChange={(event) => setServiceDueOn(event.target.value)}
            required
            type="date"
            value={serviceDueOn}
          />
          <label className="flex min-h-11 items-center gap-3 text-sm text-[#111827]">
            <input
              checked={isDualControl}
              className="size-4 accent-primary"
              onChange={(event) => setIsDualControl(event.target.checked)}
              type="checkbox"
            />
            Dual-control equipped
          </label>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setIsCreateOpen(false)} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              Add vehicle
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        confirmLabel="Report breakdown"
        description="This marks the vehicle as Breakdown, increments its breakdown count, creates an alert, and returns affected future scheduled lessons."
        isDestructive
        isLoading={isReporting}
        isOpen={Boolean(target)}
        onCancel={() => setTarget(null)}
        onConfirm={handleReportBreakdown}
        title={`Report ${target?.vehicleName ?? "vehicle"} breakdown?`}
      />
    </div>
  );
}
