type ErrorLike = {
  code?: string;
  message?: string;
};

const ERROR_TITLES: Record<string, string> = {
  VALIDATION_FAILED: "Check the details",
  UNAUTHENTICATED: "Please sign in",
  FORBIDDEN: "Not allowed",
  NOT_FOUND: "Not found",
  LESSON_OVERLAP: "This time is already booked",
  ILLEGAL_TRANSITION: "Action not available",
  NO_LLR_ON_FILE: "Learner's licence missing",
  LICENCE_NOT_ELIGIBLE: "Too early for licence test",
  LICENCE_EXPIRED: "Learner's licence expired",
  BALANCE_DUE: "Pending balance due",
  INTERNAL_ERROR: "Something went wrong",
};

const ERROR_FALLBACK_MESSAGES: Record<string, string> = {
  VALIDATION_FAILED: "Please check the details and try again.",
  UNAUTHENTICATED: "Please sign in to continue.",
  FORBIDDEN: "Your account does not have access to this action.",
  NOT_FOUND: "We could not find that item.",
  LESSON_OVERLAP: "That time is already booked. Pick another time.",
  ILLEGAL_TRANSITION: "That change is not allowed right now.",
  NO_LLR_ON_FILE: "Add a learner's licence date before booking a test.",
  LICENCE_NOT_ELIGIBLE: "It is too early to book this driving test.",
  LICENCE_EXPIRED: "This learner's licence has expired and needs renewal.",
  BALANCE_DUE: "Clear the pending balance before booking a driving test.",
  INTERNAL_ERROR: "Something went wrong. Please try again.",
};

const TECHNICAL_PATTERN =
  /(\b(?:HTTP|status(?:\s+code)?|error)\s*[:#]?\s*[1-5]\d{2}\b|\b(?:VALIDATION_FAILED|UNAUTHENTICATED|FORBIDDEN|NOT_FOUND|LESSON_OVERLAP|ILLEGAL_TRANSITION|NO_LLR_ON_FILE|LICENCE_NOT_ELIGIBLE|LICENCE_EXPIRED|BALANCE_DUE|INTERNAL_ERROR|SQLSTATE|23P01|23514)\b|[{}[\]])/i;

function extractErrorLike(input: unknown): ErrorLike {
  if (typeof input !== "object" || input === null) {
    return typeof input === "string" ? { message: input } : {};
  }
  const record = input as Record<string, unknown>;
  if (typeof record.error === "object" && record.error !== null) {
    const nested = record.error as Record<string, unknown>;
    return {
      code: typeof nested.code === "string" ? nested.code : undefined,
      message: typeof nested.message === "string" ? nested.message : undefined,
    };
  }
  return {
    code: typeof record.code === "string" ? record.code : undefined,
    message: typeof record.message === "string" ? record.message : undefined,
  };
}

export function formatErrorTitle(code?: string): string {
  if (!code) return "Something went wrong";
  return ERROR_TITLES[code] ?? "Something went wrong";
}

const BUSINESS_REFUSAL_CODES = new Set([
  "LESSON_OVERLAP",
  "ILLEGAL_TRANSITION",
  "NO_LLR_ON_FILE",
  "LICENCE_NOT_ELIGIBLE",
  "LICENCE_EXPIRED",
  "BALANCE_DUE",
]);

export function isBusinessRefusalCode(code?: string): boolean {
  return Boolean(code && BUSINESS_REFUSAL_CODES.has(code));
}

export function formatErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  const { code, message } = extractErrorLike(error);
  const trimmed = message?.trim() ?? "";

  if (trimmed && !TECHNICAL_PATTERN.test(trimmed)) {
    return trimmed;
  }

  if (code && ERROR_FALLBACK_MESSAGES[code]) {
    return ERROR_FALLBACK_MESSAGES[code];
  }

  return fallback;
}
