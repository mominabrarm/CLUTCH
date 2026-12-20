export type WorkHoursSchedule = {
  openTime: string;
  closeTime: string;
  slotStepMinutes?: number;
};

export function parseHhmmMinutes(hhmm: string): number {
  const [hoursStr, minutesStr] = hhmm.split(":");
  return Number(hoursStr) * 60 + Number(minutesStr);
}

export function getWorkHoursValidationError(
  workStart: string,
  workEnd: string,
  schedule?: WorkHoursSchedule
): { field: "workStart" | "workEnd"; message: string } | null {
  const startMinutes = parseHhmmMinutes(workStart);
  const endMinutes = parseHhmmMinutes(workEnd);

  if (endMinutes <= startMinutes) {
    return { field: "workEnd", message: "Finishes work must be after starts work." };
  }
  if (endMinutes - startMinutes < 60) {
    return { field: "workEnd", message: "Work hours must be at least 1 hour." };
  }
  if (!schedule) {
    return null;
  }

  const openMinutes = parseHhmmMinutes(schedule.openTime);
  const closeMinutes = parseHhmmMinutes(schedule.closeTime);
  if (startMinutes < openMinutes || endMinutes > closeMinutes) {
    return {
      field: startMinutes < openMinutes ? "workStart" : "workEnd",
      message: `Work hours must be between ${schedule.openTime} and ${schedule.closeTime}.`,
    };
  }

  if (
    schedule.slotStepMinutes &&
    (startMinutes % schedule.slotStepMinutes !== 0 || endMinutes % schedule.slotStepMinutes !== 0)
  ) {
    return {
      field: startMinutes % schedule.slotStepMinutes !== 0 ? "workStart" : "workEnd",
      message: `Work hours must match the school's ${schedule.slotStepMinutes}-minute step.`,
    };
  }

  return null;
}
