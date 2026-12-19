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
