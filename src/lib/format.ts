const istDateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

const istTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

const istDateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

const rupeeIntegerFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 0,
});

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatDateIST(value: string | Date): string {
  return istDateFormatter.format(toDate(value));
}

export function formatTimeIST(value: string | Date): string {
  return istTimeFormatter.format(toDate(value));
}

export function formatDateTimeIST(value: string | Date): string {
  return istDateTimeFormatter.format(toDate(value));
}

export function formatRupees(amount: string): string {
  const isNegative = amount.startsWith("-");
  const [whole = "0", fraction = ""] = (isNegative ? amount.slice(1) : amount).split(".");
  const safeWhole = /^\d+$/.test(whole) ? whole : "0";
  const formattedWhole = rupeeIntegerFormatter.format(BigInt(safeWhole));
  const formattedFraction = fraction.padEnd(2, "0").slice(0, 2);
  return `${isNegative ? "-" : ""}₹${formattedWhole}.${formattedFraction}`;
}

export function formatDateInputIST(value: string | Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Kolkata",
    year: "numeric",
  }).formatToParts(toDate(value));
  const dateParts = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

export function formatDateTimeInputIST(value: string | Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Kolkata",
    year: "numeric",
  }).formatToParts(toDate(value));
  const dateParts = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}T${dateParts.hour}:${dateParts.minute}`;
}

export function addDaysToDate(value: string | Date, days: number): Date {
  const date = new Date(toDate(value).getTime());
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

export function addMonthsToDate(value: string | Date, months: number): Date {
  const date = new Date(toDate(value).getTime());
  date.setUTCMonth(date.getUTCMonth() + months);
  return date;
}

export function getIstDayRange(dateStr: string): { from: string; to: string } {
  const start = new Date(`${dateStr}T00:00:00+05:30`);
  const end = new Date(start.getTime() + 24 * 60 * 60_000);
  return { from: start.toISOString(), to: end.toISOString() };
}

export function toIstIsoFromDateInput(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00+05:30`).toISOString();
}

export function toIstIsoFromDateTimeInput(dateTimeStr: string): string {
  return new Date(`${dateTimeStr}:00+05:30`).toISOString();
}

export function formatLessonProgressLabel(lesson: {
  lessonNumber: number | null;
  lessonCount: number | null;
  isTrial: boolean;
}): string {
  if (lesson.lessonNumber !== null && lesson.lessonCount !== null) {
    return `Lesson ${lesson.lessonNumber} of ${lesson.lessonCount}`;
  }
  return lesson.isTrial ? "Trial lesson" : "Lesson";
}

export const IST_OFFSET_MS = 330 * 60 * 1000;

export function formatSchoolToastPrefix(schoolName?: string): string {
  const trimmed = schoolName?.trim();
  if (!trimmed) return "Clutch";
  const shortened = trimmed.replace(/\s+driving\s+school$/i, "").trim();
  return shortened || trimmed;
}

const ENUM_LABEL_OVERRIDES: Record<string, string> = {
  ID_PROOF: "ID proof",
  LLR_EXPIRING: "LLR expiring",
  UPI: "UPI",
  WEBSITE: "Website",
  WHATSAPP: "WhatsApp",
};

export function formatEnumLabel(value: string): string {
  const override = ENUM_LABEL_OVERRIDES[value];
  if (override) return override;
  const normalized = value.trim().replaceAll("_", " ").toLowerCase();
  if (!normalized) return "";
  return `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}`;
}

export function formatWorkHoursLabel(workStart: string, workEnd: string): string {
  return `Works ${workStart}–${workEnd}`;
}

export function formatVehicleLabel(vehicleName: string, makeModel?: string | null): string {
  const model = makeModel?.trim();
  return model ? `${vehicleName} · ${model}` : vehicleName;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
