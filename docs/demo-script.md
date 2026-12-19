# Demo Script — Clutch

## 90-second demo script

Opening line:

> "Instructor Meera has a car lesson 07:00–07:45. We book her a scooter lesson at 07:30 — a different start time, still refused: 409, and here's the clashing lesson. Then we cancel a lesson starting in 2 hours — it still counts: credit stays used."

1. **Show Meera's existing lesson (`lesson-meera-demo-0700`)**
   - Open the timetable for tomorrow and show Meera Deshmukh (`9820000101`) already booked `07:00–07:45 IST` in `MH12FG0101`. Do not re-book it.
2. **Book 07:30 for Meera -> `409 LESSON_OVERLAP`**
   - Attempt to book her a `07:30–08:00 IST` lesson -> refused with `409` naming `resource: "instructor"`, `clashingLessonId: "lesson-meera-demo-0700"`, `startsAt`, and `endsAt`.
   - Point out that `07:45` back-to-back succeeds (`201`) because the exclusion range is half-open `[)`.
3. **Cancel the seeded lesson starting in ~2 h (`lesson-late-cancel-demo`)**
   - Cancel `lesson-late-cancel-demo` for Aarav Mehta (`9820000201`) -> `CANCELLED_LATE`, slot freed, credit kept (`lessonsRemaining` unchanged).
4. **Licence clock guards (`422` / `201`)**
   - Karan Verma (no LLR) -> `422 NO_LLR_ON_FILE`.
   - Riya Sharma (day 20) -> `422 LICENCE_NOT_ELIGIBLE`.
   - Siddharth Rao (day 31, zero dues) -> `201 TEST_BOOKED`.
   - Neha Kulkarni (day 190) -> `422 LICENCE_EXPIRED`.
5. **Dashboard KPIs**
   - Log in as Owner (`9820000001` / `Clutch@123`) and open `/dashboard` (live `GET /api/kpis?range=month`, CSV export, and `/api/alerts` showing Car 7 breakdown, Tanvi Joshi's LLR expiring in 3 days, scooter insurance due in 6 days, and car service due in 5 days).

## If the network dies

Everything runs locally with zero external dependencies: Postgres 16 in Docker (`clutch-db` on port `5434`) plus `npm run start` on `http://localhost:3000`. If Docker or the laptop itself stalls, play the recorded fallback video at `docs/demo-fallback.mp4` (store the recording there before going on stage).

## 5-minute pitch outline

1. **0:00–0:45 — The problem at FirstGear**
   - Phone whiteboard scheduling, forgotten enquiries, progress lost across instructors, missed LLR deadlines, zero view of revenue or vehicle costs.
   - State the thesis: _"We enforce the school's rules in the database, not the UI."_
2. **0:45–2:30 — Live 90-second demo path**
   - Run steps 1–5 above on the freshly reset seeded database (`npm run db:reset`).
3. **2:30–3:30 — Money, fleet, and parent trust**
   - Show GST split (18% taxable courses/extra lessons vs untaxed `GOVT_FEE`), part payments (`CASH`, `CARD`, `UPI`), and `BALANCE_DUE` blocking test booking.
   - Show `VehicleCost` including a `FINE` traced directly to `lesson-meera-prev-1`.
   - Open the read-only parent share link (`demo-aarav-progress-token`) with no login and no private fields exposed.
4. **3:30–4:15 — Proof & architecture**
   - Walk through the 15-table Postgres schema, `btree_gist` exclusion constraints (inline `tstzrange`, no generated columns), and SQLSTATE `23P01` mapping.
   - Quote the three proof numbers from `README.md`: `16 / 16` tests green, `20` rounds (`20` accepted, `20` refused, `0` double-bookings), and `under 120 ms on 2,000+ seeded lessons`.
5. **4:15–5:00 — Cut list & close**
   - Name the cut list upfront (practice tests, parent accounts, RTO forms, SMS/WhatsApp, simulator scheduling, auto-reassignment, e-signature).
   - End with: _"What would you want built next, if this were your product?"_
