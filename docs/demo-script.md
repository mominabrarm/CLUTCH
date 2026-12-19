# Demo Script — Clutch

## 90-second demo script

1. **0:00–0:15 — Opening hook (say verbatim)**
   > "Instructor Meera has a car lesson 07:00–07:45. We book her a scooter lesson at 07:30 — a different start time, still refused: 409, and here's the clashing lesson. Then we cancel a 10:00 lesson at 08:00 — it still counts: 12 of 20 used becomes 13 of 20."
2. **0:15–0:35 — Offset booking refused (`409 LESSON_OVERLAP`)**
   - Show Meera Deshmukh (`9820000101`) already booked tomorrow `07:00–07:45 IST` in `MH12FG0101`.
   - Submit a scooter booking at `07:30–08:00 IST` -> refused with `409`, naming `resource: "instructor"`, `clashingLessonId`, `startsAt`, and `endsAt`.
   - Submit a back-to-back booking at `07:45` -> accepted (`201`) because the exclusion range is half-open `[)`.
3. **0:35–0:55 — Late cancel penalty**
   - Cancel a lesson >= 3 hours out -> `CANCELLED_FREE`, credit restored, slot freed.
   - Cancel a lesson < 3 hours out -> `CANCELLED_LATE`, credit stays used, slot freed.
   - Cancel a second time -> `409 ILLEGAL_TRANSITION`.
4. **0:55–1:15 — Licence clock & dues guard (`422`)**
   - Karan Verma (no LLR) -> `422 NO_LLR_ON_FILE`.
   - Riya Sharma (day 20) -> `422 LICENCE_NOT_ELIGIBLE`.
   - Neha Kulkarni (day 190) -> `422 LICENCE_EXPIRED`.
   - Omkar Kale (unpaid invoice) -> `422 BALANCE_DUE`.
   - Siddharth Rao (day 31, zero dues) -> `201 TEST_BOOKED`.
5. **1:15–1:30 — Owner KPIs & alerts**
   - Log in as Owner (`9820000001` / `Clutch@123`).
   - Show `GET /api/kpis?range=month` and CSV export (`GET /api/kpis/export?range=month`).
   - Show `GET /api/alerts`: **Car 7** (`MH12FG0107`) in `BREAKDOWN` (`breakdownCount: 2`), **Tanvi Joshi**'s LLR expiring in 3 days, scooter insurance due in 6 days, car service due in 5 days.

## 5-minute pitch outline

1. **0:00–0:45 — The problem at FirstGear**
   - Phone whiteboard scheduling, forgotten enquiries, progress trapped in instructors' heads, missed LLR windows, zero visibility into revenue or vehicle costs.
   - State the thesis: *"We enforce the school's rules in the database, not the UI."*
2. **0:45–2:30 — Live 90-second demo path**
   - Run the 4 live refusals/KPI steps above on the seeded database (~2,070+ lessons across 60 days).
3. **2:30–3:30 — Money, fleet, and parent trust**
   - Show GST split (18% taxable courses/extra lessons vs untaxed `GOVT_FEE`), part payments (`CASH`, `CARD`, `UPI`), and `BALANCE_DUE` blocking test booking.
   - Show `VehicleCost` including a `FINE` traced directly to `lesson-meera-prev-1`.
   - Open the read-only parent share link (`demo-aarav-progress-token`) and point out no login and no private fields exposed.
4. **3:30–4:15 — Proof & architecture**
   - Walk through the 15-table Postgres schema, `btree_gist` exclusion constraints (inline `tstzrange`, no generated columns), and SQLSTATE `23P01` mapping.
   - Quote the three proof numbers from `README.md`: `16 / 16` tests green, `20` concurrent overlap rounds (`0` double-bookings), and `117.89 ms` for `GET /api/lessons`.
5. **4:15–5:00 — Cut list & close**
   - Name the cut list upfront (practice tests, parent accounts, RTO forms, SMS/WhatsApp, simulator scheduling, auto-reassignment, e-signature).
   - End with: *"What would you want built next, if this were your product?"*
