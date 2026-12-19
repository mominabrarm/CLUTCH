# Locked Decisions

- Stack is fixed to Next.js 14.2 (App Router), TypeScript strict, Prisma 5.22, Postgres 16 in Docker, Zod, bcryptjs, jose, Tailwind CSS, lucide-react, and Vitest; the Odoo-framework requirement starts January 2027 and architecture is open for this event.
- Overlap prevention uses Postgres `btree_gist` exclusion constraints on `instructor_id`, `vehicle_id`, and `learner_id` with half-open `tstzrange(starts_at, ends_at, '[)')` rather than a unique index, because unique indexes only catch identical start times.
- Range expressions live inline inside each exclusion constraint (never as generated columns) because Prisma does not track generated columns and would attempt to drop them in later migrations.
- Exclusion constraints apply only when lesson `status IN ('SCHEDULED', 'COMPLETED', 'NO_SHOW')`, so cancelled lessons immediately free their slot.
- Database overlap violations return SQLSTATE `23P01` and are mapped to `409 LESSON_OVERLAP` naming the clashing resource, lesson id, and time range.
- Trial lessons exist on a `PROSPECT` learner with `enrollment_id = NULL`, so all three overlap constraints protect trial bookings as well.
- Late cancellations (< 3 hours before start) set `CANCELLED_LATE` and free the slot while keeping the lesson credit used; cancellations >= 3 hours before start set `CANCELLED_FREE` and restore the credit.
- A no-show consumes lesson credit the same way as a late cancellation.
- Moving a lesson less than 3 hours before its current start is refused with `409`; the learner must cancel instead.
- Test booking is allowed only from `COURSE_DONE` or `FAILED`, requires an `llr_issue_date` between 30 days and 6 months ago, and requires cleared balance once Phase 2 billing lands.
- Extra lessons are recorded via a guarded `lessons_remaining > 0` decrement inside the booking transaction; when zero rows update, `is_extra = true` and `charge_amount` uses the course's extra-lesson price (₹450).
- Instructor pay hours count `COMPLETED` lessons only, computed live in SQL from `(ends_at - starts_at)`.
- `ProgressNote` is never cut: it captures skills practised and rating 1-5 (`lesson_id` unique) and feeds the learner readiness flag (last 3 ratings all >= 4).
- All timestamps are stored as `timestamptz(3)` in UTC and converted to `Asia/Kolkata` (IST) only for range boundaries and display.
- All money columns use `DECIMAL(12, 2)` and never JavaScript floating-point arithmetic.
- Every route is denied by default via `requireSession(roles)`; only `POST /api/auth/login` and `GET /api/share/[token]` are public.
- NextAuth/OAuth, Redis/queues, external SMS/WhatsApp, multi-tenancy, and native mobile apps are deliberately not used.
