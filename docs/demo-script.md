# Demo Script — Clutch (Phase 1)

## Opening line (memorise)

> "Instructor Meera has a car lesson 07:00–07:45. We book her a scooter lesson at 07:30 — a different start time, still refused: 409, and here's the clashing lesson. Then we cancel a 10:00 lesson at 08:00 — it still counts: 12 of 20 used becomes 13 of 20."

## 4-step live demo path

1. **Offset booking refused (`409 LESSON_OVERLAP`)**
   - Show Meera Deshmukh (`9820000101`) already booked tomorrow `07:00–07:45 IST` in `MH12FG0101`.
   - Attempt to book her a scooter lesson `07:30–08:00 IST`.
   - Show the `409` response body naming `resource: "instructor"`, `clashingLessonId`, `startsAt`, and `endsAt`.
   - Contrast with a back-to-back `07:45` booking, which succeeds (`201`) because the exclusion range is half-open `[)`.

2. **Late cancel penalty**
   - Cancel a scheduled lesson >= 3 hours before start -> `CANCELLED_FREE`, credit restored, slot freed.
   - Cancel a scheduled lesson < 3 hours before start -> `CANCELLED_LATE`, credit stays used, slot freed.
   - Cancel the same lesson a second time -> `409 ILLEGAL_TRANSITION`.

3. **Licence clock (`422` guards)**
   - Attempt `POST /api/enrollments/[id]/test` on **Karan Verma** (no LLR) -> `422 NO_LLR_ON_FILE`.
   - Attempt on **Riya Sharma** (`llr_issue_date` 20 days ago) -> `422 LICENCE_NOT_ELIGIBLE`.
   - Attempt on **Neha Kulkarni** (`llr_issue_date` 190 days ago) -> `422 LICENCE_EXPIRED`.
   - Attempt on **Siddharth Rao** (`llr_issue_date` 31 days ago) -> `201 TEST_BOOKED`.

4. **Owner KPIs and alerts**
   - Log in as Owner (`9820000001` / `Clutch@123`).
   - Show `GET /api/kpis?range=week`: live lesson count and instructor hours taught (`COMPLETED` lessons only).
   - Show `GET /api/alerts`: **Car 7** (`MH12FG0107`) in `BREAKDOWN`, **Tanvi Joshi**'s LLR expiring in 3 days, insurance and service due alerts.

## Proof numbers to quote (update after each test run)

- Tests passing: `<fill from npm test output>`
- Concurrent overlapping bookings: 20 rounds (40 simultaneous requests), 0 double-bookings
- Slot / lessons query time on seeded data: `<fill measured ms>`

## Pitch rules

- Open with the user or the refusal, never architecture.
- Say out loud: *"We enforce the school's rules in the database, not the UI."*
- End with: *"What would you want built next, if this were your product?"*
