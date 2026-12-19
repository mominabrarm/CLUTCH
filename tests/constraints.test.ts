import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createIsolatedFixtures, istDateAt } from "./helpers";

type ConstraintRow = {
  conname: string;
  contype: string;
  definition: string;
};

type ExtensionRow = {
  extname: string;
};

const REQUIRED_EXCLUSION_CONSTRAINTS = [
  "lessons_no_instructor_overlap",
  "lessons_no_vehicle_overlap",
  "lessons_no_learner_overlap",
];

afterAll(async () => {
  await prisma.$disconnect();
});

describe("database constraints", () => {
  it("installs btree_gist extension", async () => {
    const rows = await prisma.$queryRaw<ExtensionRow[]>`
      SELECT extname FROM pg_extension WHERE extname = 'btree_gist'
    `;
    expect(rows).toHaveLength(1);
  });

  it("keeps all three lesson overlap exclusion constraints", async () => {
    const rows = await prisma.$queryRaw<ConstraintRow[]>`
      SELECT c.conname, c.contype::text AS contype, pg_get_constraintdef(c.oid) AS definition
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      WHERE t.relname = 'lessons' AND c.contype = 'x'
    `;
    const byName = new Map(rows.map((row) => [row.conname, row.definition]));

    for (const name of REQUIRED_EXCLUSION_CONSTRAINTS) {
      const def = byName.get(name);
      expect(def, `Missing exclusion constraint ${name}`).toBeDefined();
      expect(def).toContain("tstzrange");
      expect(def).toContain("[)");
      expect(def).toContain("SCHEDULED");
      expect(def).toContain("COMPLETED");
      expect(def).toContain("NO_SHOW");
    }
  });

  it("keeps required CHECK constraints on lessons, enrollments, and progress_notes", async () => {
    const lessonChecks = await prisma.$queryRaw<ConstraintRow[]>`
      SELECT c.conname, c.contype::text AS contype, pg_get_constraintdef(c.oid) AS definition
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      WHERE t.relname = 'lessons' AND c.contype = 'c'
    `;
    expect(
      lessonChecks.some(
        (row) => row.conname === "lessons_ends_after_starts" && row.definition.includes("ends_at")
      )
    ).toBe(true);
    expect(
      lessonChecks.some(
        (row) =>
          row.conname === "lessons_min_duration" &&
          row.definition === "CHECK (((ends_at - starts_at) >= '00:20:00'::interval))"
      )
    ).toBe(true);

    const enrollmentChecks = await prisma.$queryRaw<ConstraintRow[]>`
      SELECT c.conname, c.contype::text AS contype, pg_get_constraintdef(c.oid) AS definition
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      WHERE t.relname = 'enrollments' AND c.contype = 'c'
    `;
    expect(
      enrollmentChecks.some(
        (row) => row.definition.includes("lessons_remaining") && row.definition.includes("0")
      )
    ).toBe(true);

    const noteChecks = await prisma.$queryRaw<ConstraintRow[]>`
      SELECT c.conname, c.contype::text AS contype, pg_get_constraintdef(c.oid) AS definition
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      WHERE t.relname = 'progress_notes' AND c.contype = 'c'
    `;
    expect(
      noteChecks.some(
        (row) =>
          row.definition.includes("rating") &&
          row.definition.includes("1") &&
          row.definition.includes("5")
      )
    ).toBe(true);
  });

  it("keeps unique invoice_lines.lesson_id index and vehicles.breakdown_count column", async () => {
    const indexes = await prisma.$queryRaw<Array<{ indexname: string }>>`
      SELECT indexname FROM pg_indexes
      WHERE tablename = 'invoice_lines' AND indexname = 'invoice_lines_lesson_id_key'
    `;
    expect(indexes).toHaveLength(1);

    const columns = await prisma.$queryRaw<Array<{ column_name: string }>>`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'vehicles' AND column_name = 'breakdown_count'
    `;
    expect(columns).toHaveLength(1);
  });

  it("rejects overlapping lessons directly in Postgres with SQLSTATE 23P01", async () => {
    const fx = await createIsolatedFixtures("pg-overlap");
    try {
      await prisma.lesson.create({
        data: {
          learnerId: fx.learnerId,
          enrollmentId: fx.enrollmentId,
          instructorId: fx.instructorId,
          vehicleId: fx.vehicleId,
          startsAt: istDateAt(5, 7, 0),
          endsAt: istDateAt(5, 7, 45),
          status: "SCHEDULED",
        },
      });

      let sqlState: string | undefined;
      try {
        await prisma.lesson.create({
          data: {
            learnerId: fx.learnerId,
            enrollmentId: fx.enrollmentId,
            instructorId: fx.instructorId,
            vehicleId: fx.vehicleId,
            startsAt: istDateAt(5, 7, 30),
            endsAt: istDateAt(5, 8, 0),
            status: "SCHEDULED",
          },
        });
      } catch (err) {
        const text = String(err);
        if (text.includes("23P01") || text.includes("exclusion constraint")) {
          sqlState = "23P01";
        }
      }
      expect(sqlState).toBe("23P01");
    } finally {
      await fx.cleanup();
    }
  });
});
