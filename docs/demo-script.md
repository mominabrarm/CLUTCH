# Demo Script — Clutch (Final)

## Opening line (say verbatim)

> "In round 2 you asked three things — here is each one, changed."

1. **Flexible, owner-controlled hours & slots** — Lesson length comes from each course (car 45, scooter 30, refresher 60). Opening hours, closing time, and booking start step (15, 30, or 60 min) live in school settings (`school_profile`), while each instructor has custom `workStart` and `workEnd` hours.
2. **Plain messages that help resolve clashes** — No raw status codes on screen. A clash returns a friendly IST message plus up to 3 one-click alternative slots; a licence refusal shows the first eligible date.
3. **Real onboarding for any new school** — Empty database -> `/setup` creates the school and first owner once (`201`, then `409`), and every newly added user is forced to change their temporary password before accessing any route.

## Live final walkthrough

1. **Staff-only learner onboarding (enquiry → convert)**
   - Staff record a new enquiry (`POST /api/enquiries`), convert the prospect to a learner with a course (`POST /api/learners/[id]/convert`) to receive a temporary password, then the learner logs in with their mobile number and must change the password on first login before accessing any route.
2. **Change closing time (school settings)**
   - As Owner (`9820000001` / `Clutch@123`), lower `closeTime` (e.g. `20:00` -> `18:00`) and show `/api/slots` immediately drops all later slots so no lesson ends after closing time. Restore `20:00` afterwards.
3. **Book a lesson**
   - Open `/booking`, choose a learner and date, show the slot dropdown matching the course duration and school hours, and show Meera Deshmukh's existing tomorrow lesson (`lesson-meera-demo-0700`, `07:00-07:45 IST`).
4. **Clash with one-click suggestions**
   - Attempt to book Meera at `07:30 IST` -> refused with a plain-English IST message naming the clash and offering 1–3 alternative slots (`suggestions`). Click a suggestion to book cleanly (`201`).
   - Optionally cancel `lesson-late-cancel-demo` (~2 h out) to show `CANCELLED_LATE` freeing the slot while keeping credit used.
5. **Licence refusal with eligible date**
   - Attempt test booking on Karan Verma (no LLR), Riya Sharma (day 20 — shows the first eligible date), Neha Kulkarni (day 190 — expired), and Siddharth Rao (day 31, zero dues — accepted `201`).
6. **Close with live KPIs & proof**
   - Show `/dashboard` (`GET /api/kpis?range=month`, CSV export, and `/api/alerts` for Car 7 breakdown, Tanvi Joshi's expiring LLR, scooter insurance, and car service).
   - Quote the three proof numbers from `README.md`: `Test Files 9 passed (9)`, `Tests 55 passed (55)` (`concurrency.test.ts`, `constraints.test.ts`, `contract.test.ts`, `duration.test.ts`, `events.test.ts`, `ops-features.test.ts`, `timing.test.ts`, `validation.test.ts`, `whatsapp.test.ts`), `20` rounds (`20` accepted, `20` refused, `0` double-bookings), and `about 155 ms on 2,000+ seeded lessons`.

## If the network dies

Everything runs locally with zero external dependencies: Postgres 16 in Docker (`clutch-db` on port `5434`) plus `npm run start` on `http://localhost:3000`. If Docker or the laptop stalls, play the fallback recording kept on the presenting laptop (not committed to the repo); check it is there before the event.

## Cut list & close

- Cut list: practice-test engine (readiness comes from last 3 ratings >= 4), parent account role (read-only share link instead), RTO form generation, simulator/theory scheduling, SMS/WhatsApp, auto-reassignment of broken cars, and e-signature.
- End with: _"What would you want built next, if this were your product?"_
