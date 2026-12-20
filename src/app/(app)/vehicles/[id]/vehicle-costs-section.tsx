"use client";

import type { FormEvent } from "react";
import type { Vehicle, VehicleCost, VehicleCostType } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, type TableColumn } from "@/components/ui/table";
import {
  formatDateTimeIST,
  formatEnumLabel,
  formatRupees,
  formatVehicleLabel,
} from "@/lib/format";

type TracedDriver = {
  lessonId: string;
  instructorName: string;
  learnerName: string;
};

type VehicleCostsSectionProps = {
  vehicle: Vehicle;
  canManageFleet: boolean;
  costs: VehicleCost[];
  totalCost: string;
  costType: VehicleCostType;
  amount: string;
  occurredAt: string;
  note: string;
  costError: string | null;
  amountFieldError: string | undefined;
  tracedDriver: TracedDriver | null | undefined;
  isSaving: boolean;
  onCostTypeChange: (value: VehicleCostType) => void;
  onAmountChange: (value: string) => void;
  onOccurredAtChange: (value: string) => void;
  onNoteChange: (value: string) => void;
  onDismissError: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function VehicleCostsSection({
  vehicle,
  canManageFleet,
  costs,
  totalCost,
  costType,
  amount,
  occurredAt,
  note,
  costError,
  amountFieldError,
  tracedDriver,
  isSaving,
  onCostTypeChange,
  onAmountChange,
  onOccurredAtChange,
  onNoteChange,
  onDismissError,
  onSubmit,
}: VehicleCostsSectionProps) {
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
    { key: "note", header: "Note", render: (cost) => cost.note ?? "None" },
    {
      key: "traced",
      header: "Fine trace",
      render: (cost) =>
        cost.tracedLessonId ? (
          <Badge variant="warning">Lesson {cost.tracedLessonId}</Badge>
        ) : (
          <span className="text-[#4B5563]">None</span>
        ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (cost) => <span className="font-medium">{formatRupees(cost.amount)}</span>,
    },
  ];

  return (
    <>
      {canManageFleet ? (
        <Card>
          <h2 className="text-base font-semibold text-[#111111]">Record vehicle cost</h2>
          <form className="mt-4 space-y-4" onSubmit={onSubmit}>
            {costError ? <ErrorBanner message={costError} onDismiss={onDismissError} /> : null}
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
                onChange={(event) => onCostTypeChange(event.target.value as VehicleCostType)}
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
                onChange={(event) => onAmountChange(event.target.value)}
                placeholder="e.g. 1200.00"
                required
                type="text"
                value={amount}
              />
              <Input
                label="Occurred at (IST)"
                onChange={(event) => onOccurredAtChange(event.target.value)}
                required
                type="datetime-local"
                value={occurredAt}
              />
              <Input
                label="Note (optional)"
                onChange={(event) => onNoteChange(event.target.value)}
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
    </>
  );
}
