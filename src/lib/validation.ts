import { z } from "zod";

const IST_OFFSET_MS = 330 * 60 * 1000;
const MAX_MONEY_PAISA = 100_000_000n;

export const MOBILE_PHONE_REGEX = /^[6-9]\d{9}$/;
export const INDIAN_PLATE_REGEX = /^[A-Z]{2}\d{2}[A-Z]{1,2}\d{4}$/;
export const LLR_NUMBER_REGEX = /^[A-Z0-9/]{5,20}$/;
export const PERSON_NAME_REGEX = /^[A-Za-z.\s']+$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function sanitizeMobileInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 10);
}

export function normalizePlateInput(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function sanitizeLlrNumberInput(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9/]/g, "")
    .slice(0, 20);
}

export function getTodayIstDateString(now = new Date()): string {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function toIstDateString(date: Date): string {
  return getTodayIstDateString(date);
}

export function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_ONLY_REGEX.test(dateStr)) return false;
  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function parseDateInputToIstIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (isValidCalendarDate(trimmed)) {
    return `${trimmed}T00:00:00+05:30`;
  }
  const timestamp = Date.parse(trimmed);
  if (Number.isNaN(timestamp)) return null;
  return new Date(timestamp).toISOString();
}

export function getDateOfBirthError(
  dobStr: string,
  vehicleType: "CAR" | "SCOOTER",
  todayIst = getTodayIstDateString()
): string | null {
  const trimmed = dobStr.trim();
  if (!trimmed) return "Enter your date of birth.";
  if (!isValidCalendarDate(trimmed)) return "Enter a valid date of birth.";
  if (trimmed > todayIst) return "Date of birth cannot be in the future.";

  const [dobY, dobM, dobD] = trimmed.split("-").map(Number);
  const [todayY, todayM, todayD] = todayIst.split("-").map(Number);
  const hasHadBirthdayThisYear = todayM > dobM || (todayM === dobM && todayD >= dobD);
  const age = todayY - dobY - (hasHadBirthdayThisYear ? 0 : 1);

  if (vehicleType === "CAR" && age < 18) {
    return "Must be at least 18 years old for a car course.";
  }
  if (vehicleType === "SCOOTER" && age < 16) {
    return "Must be at least 16 years old for a scooter course.";
  }
  return null;
}

export function getLlrIssueDateError(
  value: string,
  todayIst = getTodayIstDateString()
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (DATE_ONLY_REGEX.test(trimmed)) {
    if (!isValidCalendarDate(trimmed)) return "Enter a valid LLR issue date.";
    if (trimmed > todayIst) return "LLR issue date cannot be in the future.";
    return null;
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) return "Enter a valid LLR issue date.";
  if (toIstDateString(new Date(parsedMs)) > todayIst) {
    return "LLR issue date cannot be in the future.";
  }
  return null;
}

export function getBookingDateError(
  dateStr: string,
  todayIst = getTodayIstDateString()
): string | null {
  const trimmed = dateStr.trim();
  if (!trimmed) return "Choose a lesson date.";
  if (!isValidCalendarDate(trimmed)) return "Enter a valid booking date.";
  if (trimmed < todayIst) return "Booking date cannot be in the past.";
  return null;
}

export const mobilePhoneSchema = z
  .string()
  .trim()
  .min(1, "Enter your 10-digit mobile number")
  .regex(MOBILE_PHONE_REGEX, "Enter a 10-digit mobile number starting with 6–9.");

export const schoolPhoneSchema = z
  .string()
  .trim()
  .refine((value) => {
    if (!/^[0-9][0-9\s-]{8,18}[0-9]$/.test(value)) return false;
    const digits = value.replace(/\D/g, "");
    return digits.length === 10 || digits.length === 11;
  }, "Enter a 10 or 11 digit school phone number, e.g. 020 2567 8900.");

export const loginIdentifierSchema = z
  .string()
  .trim()
  .min(1, "Enter your 10-digit mobile number or email.")
  .superRefine((value, ctx) => {
    if (/^\d+$/.test(value)) {
      if (!MOBILE_PHONE_REGEX.test(value)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter your 10-digit mobile number",
        });
      }
      return;
    }
    if (!z.string().email().safeParse(value).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enter a valid mobile number or email.",
      });
    }
  });

export const personNameSchema = z
  .string()
  .trim()
  .min(2, "Name must be between 2 and 60 characters.")
  .max(60, "Name must be between 2 and 60 characters.")
  .regex(PERSON_NAME_REGEX, "Name can contain only letters, spaces, . and '.")
  .refine((value) => value.replace(/[^A-Za-z]/g, "").length >= 2, {
    message: "Name must include at least 2 letters.",
  });

export const optionalEmailSchema = z.preprocess((value) => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}, z.string().email("Enter a valid email address.").optional());

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters with a letter and a number.")
  .max(128, "Password must be at most 128 characters.")
  .refine(
    (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
    "Password must be at least 8 characters with a letter and a number."
  );

export const llrNumberSchema = z.preprocess((value) => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().toUpperCase();
  return trimmed === "" ? undefined : trimmed;
}, z.string().regex(LLR_NUMBER_REGEX, "LLR number must be 5–20 characters using letters, digits, and /.").optional());

export const optionalDateOfBirthSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  },
  z
    .string()
    .refine(isValidCalendarDate, "Enter a valid date of birth.")
    .refine((value) => value <= getTodayIstDateString(), "Date of birth cannot be in the future.")
    .optional()
);

export const optionalLlrIssueDateSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  },
  z
    .string()
    .refine((value) => getLlrIssueDateError(value) === null, {
      message: "LLR issue date cannot be in the future.",
    })
    .optional()
);

export const indianPlateSchema = z
  .string()
  .transform((value) => normalizePlateInput(value.trim()))
  .refine((value) => INDIAN_PLATE_REGEX.test(value), {
    message: "Enter a valid Indian number plate like MH12FG0107.",
  });

export const validDateInputSchema = z
  .string()
  .trim()
  .min(1, "Choose a date.")
  .refine(isValidCalendarDate, "Enter a valid date.");

function parseMoneyPaisa(value: string): bigint {
  const [wholeStr, fracStr = ""] = value.split(".");
  return BigInt(wholeStr) * 100n + BigInt(fracStr.padEnd(2, "0"));
}

export const positiveMoneySchema = z.preprocess(
  (value) => (typeof value === "number" ? String(value) : value),
  z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount with up to 2 decimal places.")
    .refine((value) => {
      const paisa = parseMoneyPaisa(value);
      return paisa > 0n && paisa <= MAX_MONEY_PAISA;
    }, "Amount must be positive and at most ₹10,00,000.")
);

export const nonNegativeMoneySchema = z.preprocess(
  (value) => (typeof value === "number" ? String(value) : value),
  z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount with up to 2 decimal places.")
    .refine((value) => {
      const paisa = parseMoneyPaisa(value);
      return paisa >= 0n && paisa <= MAX_MONEY_PAISA;
    }, "Amount must be between ₹0 and ₹10,00,000.")
);

export const pickupAddressSchema = z
  .string()
  .trim()
  .min(5, "Pickup address must be at least 5 characters.")
  .max(120, "Pickup address must be at most 120 characters.");

export const nullableGstinSchema = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim().toUpperCase();
  return trimmed === "" ? null : trimmed;
}, z.string().regex(GSTIN_REGEX, "Enter a valid 15-character GSTIN, e.g. 27ABCDE1234F1Z5.").nullable().optional());

export const optionalGstinSchema = z.preprocess((value) => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().toUpperCase();
  return trimmed === "" ? undefined : trimmed;
}, z.string().regex(GSTIN_REGEX, "Enter a valid 15-character GSTIN, e.g. 27ABCDE1234F1Z5.").optional());

export const lessonDurationSchema = z.coerce
  .number({ invalid_type_error: "Duration must be a whole number of minutes." })
  .int("Duration must be a whole number of minutes.")
  .min(20, "A lesson must be at least 20 minutes.")
  .max(120, "A lesson can be at most 120 minutes.")
  .refine((minutes) => minutes % 5 === 0, "Lesson duration must be in 5-minute steps.");

export const signupSchema = z
  .object({
    name: personNameSchema,
    phone: mobilePhoneSchema,
    email: optionalEmailSchema,
    dateOfBirth: z.string().trim().min(1, "Enter your date of birth."),
    vehicleType: z.enum(["CAR", "SCOOTER"]),
    preferredCourseId: z.string().trim().min(1, "Choose a preferred course."),
    pickupAddress: pickupAddressSchema,
    password: passwordSchema,
    role: z
      .literal("LEARNER", {
        errorMap: () => ({ message: "Only learner accounts can be created through sign-up." }),
      })
      .optional(),
  })
  .superRefine((data, ctx) => {
    const dobError = getDateOfBirthError(data.dateOfBirth, data.vehicleType);
    if (dobError) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: dobError,
        path: ["dateOfBirth"],
      });
    }
  });

export const signupFormSchema = z
  .object({
    name: personNameSchema,
    phone: mobilePhoneSchema,
    email: optionalEmailSchema,
    dateOfBirth: z.string().trim().min(1, "Enter your date of birth."),
    vehicleType: z.enum(["CAR", "SCOOTER"]),
    preferredCourseId: z.string().trim().min(1, "Choose a preferred course."),
    pickupAddress: pickupAddressSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .superRefine((data, ctx) => {
    const dobError = getDateOfBirthError(data.dateOfBirth, data.vehicleType);
    if (dobError) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: dobError,
        path: ["dateOfBirth"],
      });
    }
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Passwords do not match.",
        path: ["confirmPassword"],
      });
    }
  });

export type SignupInput = z.infer<typeof signupSchema>;
