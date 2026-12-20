export type ErrorCode =
  | "VALIDATION_FAILED"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "LESSON_OVERLAP"
  | "ILLEGAL_TRANSITION"
  | "NO_LLR_ON_FILE"
  | "LICENCE_NOT_ELIGIBLE"
  | "LICENCE_EXPIRED"
  | "BALANCE_DUE";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(code: ErrorCode, status: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export function getDuplicateContactMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "meta" in error) {
    const meta = error.meta as { target?: unknown } | undefined;
    const targets = Array.isArray(meta?.target) ? meta.target : [meta?.target];
    if (targets.some((field) => String(field).toLowerCase().includes("email"))) {
      return "This email address is already registered";
    }
  }
  return "This mobile number is already registered";
}
