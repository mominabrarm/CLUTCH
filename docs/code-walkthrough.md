# Code Walkthrough

Owners: **Harshit** (database and migrations), **Abrar** (auth, validation, API), **Aniket** (UI), **Pramod** (tests and docs).

## Feature map (screen → API route → service → table)

| Feature | Screen | API route(s) | Service | Table(s) |
| --- | --- | --- | --- | --- |
| First-run setup | `src/app/(auth)/setup/page.tsx` | `GET /api/setup/status`, `POST /api/setup` | `src/server/identity/service.ts` | `school_profile`, `users` |
| Login & logout | `src/app/(auth)/login/page.tsx` | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | `src/server/identity/service.ts`, `src/lib/auth/session.ts` | `users`, `instructors`, `learners` |
| Forced password change | `src/app/(auth)/change-password/page.tsx` | `POST /api/auth/change-password` | `src/server/identity/service.ts` | `users` |
| Staff & instructor accounts | `src/app/(app)/users/page.tsx` | `GET`/`POST /api/users` | `src/server/identity/service.ts` | `users`, `instructors` |
| School settings | `src/app/(app)/settings/page.tsx` | `GET`/`PATCH /api/school`, `GET /api/school/public` | `src/server/catalog/service.ts` | `school_profile` |
| Courses | `src/app/(app)/courses/page.tsx` | `GET`/`POST /api/courses`, `PATCH /api/courses/[id]` | `src/server/catalog/service.ts` | `courses` |
| Instructors & leave | `src/app/(app)/instructors/page.tsx` | `GET /api/instructors`, `PATCH /api/instructors/[id]`, `GET /api/instructors/leave`, `POST /api/instructors/[id]/leave`, `DELETE /api/instructors/leave/[leaveId]` | `src/server/catalog/service.ts`, `src/server/scheduling/service.ts` | `instructors`, `instructor_leaves`, `lessons` |
| Instructor pay | `src/app/(app)/instructor-pay/page.tsx` | `GET /api/instructors/pay` | `src/server/analytics/service.ts` | `instructors`, `lessons` |
| Enquiries | `src/app/(app)/enquiries/page.tsx` | `GET`/`POST /api/enquiries`, `PATCH /api/enquiries/[id]`, `POST /api/learners/[id]/offer-next-course` | `src/server/enquiries/service.ts` | `enquiries`, `learners` |
| Learners, convert, docs, signature | `src/app/(app)/learners/page.tsx`, `src/app/(app)/learners/[id]/page.tsx`, `learner-modals.tsx` | `GET`/`POST /api/learners`, `GET`/`PATCH /api/learners/[id]`, `POST /api/learners/[id]/convert`, `POST /api/learners/[id]/documents`, `GET`/`DELETE /api/learners/[id]/documents/[docId]`, `POST /api/enrollments/[id]/sign` | `src/server/learners/service.ts` | `learners`, `learner_documents`, `enrollments`, `users` |
| Booking & clash suggestions | `src/app/(app)/booking/page.tsx` | `GET /api/slots`, `GET /api/availability`, `GET`/`POST /api/lessons`, `PATCH /api/lessons/[id]` | `src/server/scheduling/service.ts` | `lessons`, `enrollments`, `courses`, `school_profile` |
| Timetable, cancel, complete, no-show | `src/app/(app)/lessons/page.tsx`, `src/app/(app)/today/page.tsx`, `src/app/(app)/my-lessons/page.tsx` | `POST /api/lessons/[id]/cancel`, `POST /api/lessons/[id]/complete`, `POST /api/lessons/[id]/no-show` | `src/server/scheduling/service.ts` | `lessons`, `enrollments` |
| Tomorrow reminders | `src/app/(app)/reminders/page.tsx` | `GET /api/reminders/tomorrow`, `POST /api/lessons/[id]/remind` | `src/server/scheduling/service.ts` | `lessons`, `learners`, `vehicles` |
| Progress notes & readiness | `src/app/(app)/today/page.tsx`, `src/app/(app)/learners/[id]/page.tsx`, `src/app/(app)/my-lessons/page.tsx` | `GET`/`POST /api/progress-notes` | `src/server/progress/service.ts` | `progress_notes`, `lessons` |
| Practice test (mock LL) | `src/app/(app)/practice-test/page.tsx` | `GET /api/practice-test/questions`, `GET`/`POST /api/practice-test/attempts` | `src/server/progress/service.ts` | `practice_attempts` |
| Licence tests & retakes | `src/app/(app)/learners/[id]/page.tsx` | `POST /api/enrollments/[id]/test`, `POST /api/licence-tests/[id]/result` | `src/server/licence/service.ts` | `licence_tests`, `enrollments`, `learners`, `invoices`, `payments` |
| Fleet, breakdowns, rescue, costs | `src/app/(app)/vehicles/page.tsx`, `src/app/(app)/vehicles/[id]/page.tsx`, `breakdown-rescue-card.tsx`, `vehicle-costs-section.tsx` | `GET`/`POST /api/vehicles`, `PATCH /api/vehicles/[id]`, `PATCH /api/vehicles/[id]/status`, `POST /api/vehicles/[id]/breakdown`, `GET`/`POST /api/vehicles/[id]/rescue`, `GET`/`POST /api/vehicles/[id]/costs` | `src/server/fleet/service.ts` | `vehicles`, `vehicle_costs`, `lessons` |
| Invoices & payments | `src/app/(app)/invoices/page.tsx`, `src/app/(app)/my-invoices/page.tsx` | `GET`/`POST /api/invoices`, `GET /api/invoices/[id]`, `POST /api/invoices/[id]/issue`, `POST /api/invoices/[id]/payments` | `src/server/billing/service.ts` | `invoices`, `invoice_lines`, `payments`, `enrollments` |
| KPIs, CSV export, alerts | `src/app/(app)/dashboard/page.tsx` | `GET /api/kpis`, `GET /api/kpis/export`, `GET /api/alerts` | `src/server/analytics/service.ts` | `lessons`, `payments`, `invoices`, `vehicles`, `vehicle_costs`, `licence_tests`, `enquiries`, `learners` |
| Public share links | `src/app/share/[token]/page.tsx`, `src/app/share/report/[token]/page.tsx` | `POST /api/learners/[id]/share-links`, `GET /api/share/[token]`, `POST /api/reports/share-links`, `GET /api/reports/share/[token]` | `src/server/learners/service.ts`, `src/server/analytics/service.ts` | `share_links`, `report_share_links` |
| Live SSE updates | All `(app)` screens via `src/lib/use-live-events.ts` | `GET /api/events` | `src/lib/events.ts` | In-process EventEmitter (no table) |

## Three key functions per lane

### Harshit — Database, migrations, constraints
1. **`bookLesson`** (`src/server/scheduling/service.ts`) — Validates shift/custom hours/leave/vehicle status, decrements `lessonsRemaining` with a guarded update (or marks the lesson extra), inserts in one transaction, and maps Postgres `23P01` to `409 LESSON_OVERLAP` with 1–3 `suggestions`. Uses `lessons_no_instructor_overlap`, `lessons_no_vehicle_overlap`, `lessons_no_learner_overlap`, `lessons_ends_after_starts`, `lessons_min_duration`, and `enrollments_lessons_remaining_non_negative`.
2. **`cancelLesson`** (`src/server/scheduling/service.ts`) — Claims a `SCHEDULED` lesson inside one transaction, sets `CANCELLED_FREE` (`>= 3 h`, refunds 1 credit for non-trial/non-extra course lessons) or `CANCELLED_LATE` (`< 3 h`, keeps credit used). Partial exclusion `WHERE (status IN ('SCHEDULED','COMPLETED','NO_SHOW'))` frees the slot automatically.
3. **`transitionVehicleStatus` / `reportBreakdown`** (`src/server/fleet/service.ts`) — Enforces the vehicle state machine (`BREAKDOWN` must go through `IN_SERVICE` before `AVAILABLE`), increments `breakdownCount`, raises `hasOpenAlert`, and returns affected future lessons for rescue.

### Abrar — Auth, validation, API
1. **`requireSession`** (`src/lib/auth/session.ts`) — Verifies the httpOnly `clutch_session` cookie, rejects deactivated users (`401`), checks allowed roles (`403`), and blocks API calls while `mustChangePassword` is true (`403`).
2. **`bookLicenceTest`** (`src/server/licence/service.ts`) — Checks `COURSE_DONE`/`FAILED` status, validates `llrIssueDate` between 30 days and 6 months, blocks when `getLearnerDues > 0` (`422 BALANCE_DUE`), and inserts a `LicenceTest` with the next `attemptNumber`.
3. **`createDraftInvoice` & `recordPayment`** (`src/server/billing/service.ts`) — Computes 18% GST with `Prisma.Decimal` on taxable lines only (`GOVT_FEE` untaxed), enforces one-time billing via `invoice_lines.lesson_id UNIQUE`, locks invoices with `FOR UPDATE` on payment, and rejects overpayments.

### Aniket — UI
1. **`request` and typed API wrappers** (`src/lib/api-client.ts`) — Single fetch wrapper for JSON and `FormData` uploads with normalized error objects; zero Prisma imports in UI.
2. **`renderOverlapErrorMessage` & `CancelLessonDialog`** (`src/components/lesson-board.tsx`) — Turns clash responses into plain IST sentences and warns before a `< 3 h` late cancel keeps credit used.
3. **`BookingContent`, `LearnerModals`, `BreakdownRescueCard`, `VehicleCostsSection`** — Core staff/learner screens decomposed into focused sibling components (`src/app/(app)/booking/page.tsx`, `src/app/(app)/learners/[id]/learner-modals.tsx`, `src/app/(app)/vehicles/[id]/breakdown-rescue-card.tsx`, `src/app/(app)/vehicles/[id]/vehicle-costs-section.tsx`).

### Pramod — Tests and docs
1. **`getKpis` & `exportKpisCsv`** (`src/server/analytics/service.ts`) — Live `prisma.$queryRaw` aggregates in IST for instructor hours (`COMPLETED` only), income by course, dues/top debtors, vehicle costs/breakdowns, first-try pass rate, and enquiry conversion, plus formula-safe CSV export.
2. **`getAlerts` & `getInstructorPayReport`** (`src/server/analytics/service.ts`) — Open breakdowns, insurance/service due within 7 days, LLR expiring within 7 days, and monthly instructor pay from `COMPLETED`/`NO_SHOW` lessons using `Prisma.Decimal`.
3. **Proof suite** (`tests/*.test.ts`) — 9 Vitest files / 55 tests covering `pg_constraint` + `23P01`, 20 concurrent overlap races (`0` double-bookings), auth/row scoping, cancel window, licence clock + `BALANCE_DUE`, GST + overpayments, share privacy, vehicle transitions, custom hours, flexible durations, SSE events, validation, WhatsApp links, and 1-week timetable query latency.
