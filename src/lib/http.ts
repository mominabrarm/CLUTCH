import { ZodError } from "zod";
import { AppError } from "@/lib/errors";

export function ok<T>(data: T, status = 200): Response {
  if (status === 204) {
    return new Response(null, { status: 204 });
  }
  return Response.json(data, { status });
}

export function withErrors<TArgs extends unknown[]>(
  handler: (...args: TArgs) => Promise<Response>
): (...args: TArgs) => Promise<Response> {
  return async (...args: TArgs) => {
    try {
      return await handler(...args);
    } catch (error) {
      if (error instanceof AppError) {
        return Response.json(
          {
            error: {
              code: error.code,
              message: error.message,
              ...(error.details !== undefined ? { details: error.details } : {}),
            },
          },
          { status: error.status }
        );
      }
      if (error instanceof ZodError) {
        return Response.json(
          {
            error: {
              code: "VALIDATION_FAILED",
              message: error.issues[0]?.message || "Validation failed",
              details: { issues: error.issues },
            },
          },
          { status: 400 }
        );
      }
      return Response.json(
        {
          error: {
            code: "INTERNAL_ERROR",
            message: "Internal server error",
          },
        },
        { status: 500 }
      );
    }
  };
}
