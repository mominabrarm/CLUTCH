import { AppError } from "@/lib/errors";

export type Role = "OWNER" | "STAFF" | "INSTRUCTOR" | "LEARNER";

export type Session = {
  userId: string;
  role: Role;
  learnerId?: string;
  instructorId?: string;
};

export async function requireSession(roles: Role[]): Promise<Session> {
  void roles;
  throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
}
