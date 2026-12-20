# Clutch

## Problem statement

### Driving School Management System — FirstGear Driving School, Pune (Odoo x Make-A-Ton 9.0)

FirstGear trains about 120 new learners every month across 12 dual-control cars, 6 scooters, 10 instructors, and 4 courses. Today, incoming calls slip through the cracks, the daily timetable sits on a whiteboard edited over the phone, lesson feedback disappears whenever an instructor changes, learner's licence deadlines get missed, and the owner cannot see net revenue or per-vehicle running costs. Clutch replaces that patchwork with one web app where the hardest rules live in PostgreSQL, not just the interface: no instructor, car, or learner can ever be double-booked; cancellations less than 3 hours before a lesson still use a credit; test booking respects the 30-day wait and 6-month expiry on a learner's licence; and every GST invoice separates taxable school fees from untaxed government charges.

| PS scene                           | Module                                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| A nervous beginner calls           | Enquiries, prospect-to-learner convert, and trial booking                                                                          |
| The 7 AM rush                      | Scheduling with shifts, owner-editable school hours and slot step, woman-instructor filter, overlap guards, and late-cancel window |
| Flexible bookings and clashes      | Flexible lesson length (20–120 minutes, 5-minute steps, course default), live availability for a chosen time, clash suggestions    |
| Clutch, brake and the hill start   | Progress notes (rating 1-5), readiness flag, and parent share link                                                                 |
| From learner's licence to test day | Licence clock guards, dues check, test history, and retakes                                                                        |
| Car 7 won't start                  | Fleet status state machine, breakdown alerts, vehicle costs, and fine tracing                                                      |
| The owner, at the end of the month | GST-split invoices, partial payments, live SQL KPIs, CSV export, and alerts                                                        |
| New school onboarding              | First-run setup for a new school, forced password change for new users, and live updates across roles                              |

## Run in 4 commands

Copy `.env.example` to `.env` first (set `DATABASE_URL` and `JWT_SECRET`).

```bash
npm install
npm run db:up
npm run db:reset
npm run dev
```

Postgres 16 runs in Docker (`clutch-db`, database `clutch`, port `5434`).

## Run checks

The test suite makes real HTTP calls against a running app server and Postgres. Start with `npm run test:proof` (builds, starts the server, runs tests, stops). You can also run `npm run lint`, `npm run typecheck`, start `npm run start`, and run `npm test` in a second terminal.

`db:reset` drops and reseeds; use `db:migrate` + `seed` to keep data.

Seed modes:

- Default (`npm run seed`): full demo seed with all PS scenes, 2,070 historical lessons across the past 60 days, Meera's `07:00-07:45 IST` lesson tomorrow (`lesson-meera-demo-0700`), and a `SCHEDULED` course lesson starting ~2 hours after seed time (`lesson-late-cancel-demo`) for live late-cancel demos.
- Minimal (`SEED_MODE=minimal npm run seed`): seeds only the owner account and the 4 courses.

## Entity–relationship diagram

```mermaid
erDiagram
    users ||--o| instructors : "login of"
    users |o--o| learners : "login of"
    enquiries |o--|| learners : "becomes"
    learners ||--o{ enrollments : "enrolls in"
    courses ||--o{ enrollments : "defines"
    learners ||--o{ lessons : "books"
    enrollments |o--o{ lessons : "uses credit"
    instructors ||--o{ lessons : "teaches"
    vehicles ||--o{ lessons : "assigned to"
    lessons ||--o| progress_notes : "has note"
    enrollments ||--o{ invoices : "billed by"
    invoices ||--|{ invoice_lines : "contains"
    lessons |o--o| invoice_lines : "billed once"
    invoices ||--o{ payments : "paid by"
    vehicles ||--o{ vehicle_costs : "incurs"
    lessons |o--o{ vehicle_costs : "fine traced to"
    learners ||--o{ licence_tests : "takes"
    enrollments ||--o{ licence_tests : "attempts"
    vehicles ||--o{ licence_tests : "tested in"
    learners ||--o{ share_links : "shares progress"

    users {
        string id PK
        string name
        string phone UK
        string email UK "nullable"
        string password_hash
        Role role
        boolean is_active
        boolean must_change_password
        timestamptz created_at
        timestamptz updated_at
    }
    instructors {
        string id PK
        string user_id FK "unique"
        string name
        Gender gender
        string work_start
        string work_end
        InstructorStatus status
        timestamptz created_at
        timestamptz updated_at
    }
    vehicles {
        string id PK
        string registration UK
        string nickname UK "nullable"
        string make_model "nullable"
        VehicleType type
        boolean is_dual_control
        timestamptz insurance_due_on
        timestamptz service_due_on
        VehicleStatus status
        boolean has_open_alert
        int breakdown_count
        timestamptz created_at
        timestamptz updated_at
    }
    courses {
        string id PK
        string name UK
        VehicleType vehicle_type
        decimal price
        int lesson_count
        int lesson_minutes
        decimal extra_lesson_price
        boolean includes_licence_service
        timestamptz created_at
        timestamptz updated_at
    }
    learners {
        string id PK
        string user_id FK "nullable, unique"
        LearnerStatus status
        string name
        string phone UK
        string address "nullable"
        string pickup_address "nullable"
        VehicleType vehicle_type
        timestamptz llr_issue_date "nullable"
        boolean prefers_woman_instructor
        boolean documents_complete
        string id_proof_path "nullable"
        string address_proof_path "nullable"
        string photo_path "nullable"
        timestamptz created_at
        timestamptz updated_at
    }
    enrollments {
        string id PK
        string learner_id FK
        string course_id FK
        int lessons_remaining
        EnrollmentStatus status
        timestamptz created_at
        timestamptz updated_at
    }
    lessons {
        string id PK
        string learner_id FK
        string enrollment_id FK "nullable, null for trial"
        string instructor_id FK
        string vehicle_id FK
        timestamptz starts_at
        timestamptz ends_at
        LessonStatus status
        boolean is_trial
        boolean is_extra
        decimal charge_amount
        string pickup_address "nullable"
        timestamptz created_at
        timestamptz updated_at
    }
    progress_notes {
        string id PK
        string lesson_id FK "unique"
        string_array skills
        int rating
        string comment "nullable"
        timestamptz created_at
        timestamptz updated_at
    }
    invoices {
        string id PK
        string number UK
        string enrollment_id FK
        decimal taxable_subtotal
        decimal gst_total
        decimal govt_fee_total
        decimal grand_total
        InvoiceStatus status
        timestamptz issued_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }
    invoice_lines {
        string id PK
        string invoice_id FK
        string lesson_id FK "nullable, unique"
        InvoiceLineType line_type
        string description
        int quantity
        decimal unit_price
        boolean is_taxable
        decimal gst_rate
        decimal gst_amount
        decimal line_total
        timestamptz created_at
        timestamptz updated_at
    }
    payments {
        string id PK
        string invoice_id FK
        decimal amount
        PaymentMethod method
        timestamptz paid_at
        timestamptz created_at
        timestamptz updated_at
    }
    enquiries {
        string id PK
        string learner_id FK "unique"
        EnquirySource source
        EnquiryStatus status
        string lost_reason "nullable"
        timestamptz created_at
        timestamptz updated_at
    }
    vehicle_costs {
        string id PK
        string vehicle_id FK
        VehicleCostType type
        decimal amount
        timestamptz occurred_at
        string note "nullable"
        string traced_lesson_id FK "nullable"
        timestamptz created_at
        timestamptz updated_at
    }
    licence_tests {
        string id PK
        string learner_id FK
        string enrollment_id FK
        string vehicle_id FK
        timestamptz test_date
        int attempt_number
        TestResult result "nullable"
        timestamptz created_at
        timestamptz updated_at
    }
    share_links {
        string id PK
        string learner_id FK
        string token UK
        timestamptz expires_at
        timestamptz created_at
        timestamptz updated_at
    }
    school_profile {
        string id PK
        string name
        string address
        string phone
        string email "nullable"
        string gstin "nullable"
        string open_time
        string close_time
        int slot_step_minutes
        timestamptz created_at
        timestamptz updated_at
    }
```

school_profile is a single row holding the school's details and owner-editable hours; it has no foreign keys.

### Enums

| Enum               | Values                                                                   |
| ------------------ | ------------------------------------------------------------------------ |
| `Role`             | `OWNER`, `STAFF`, `INSTRUCTOR`, `LEARNER`                                |
| `Gender`           | `FEMALE`, `MALE`, `OTHER`                                                |
| `InstructorStatus` | `ACTIVE`, `ON_LEAVE`                                                     |
| `VehicleType`      | `CAR`, `SCOOTER`                                                         |
| `VehicleStatus`    | `AVAILABLE`, `IN_SERVICE`, `BREAKDOWN`                                   |
| `LearnerStatus`    | `PROSPECT`, `ACTIVE`                                                     |
| `EnrollmentStatus` | `ACTIVE`, `COURSE_DONE`, `TEST_BOOKED`, `PASSED`, `FAILED`               |
| `LessonStatus`     | `SCHEDULED`, `COMPLETED`, `CANCELLED_FREE`, `CANCELLED_LATE`, `NO_SHOW`  |
| `InvoiceStatus`    | `DRAFT`, `ISSUED`, `PART_PAID`, `PAID`                                   |
| `InvoiceLineType`  | `COURSE_FEE`, `EXTRA_LESSON`, `REFRESHER`, `LICENCE_SERVICE`, `GOVT_FEE` |
| `PaymentMethod`    | `CASH`, `CARD`, `UPI`                                                    |
| `EnquirySource`    | `CALL`, `WALK_IN`, `WHATSAPP`                                            |
| `EnquiryStatus`    | `NEW`, `TRIAL_BOOKED`, `CONVERTED`, `LOST`                               |
| `VehicleCostType`  | `FUEL`, `SERVICE`, `INSURANCE`, `REPAIR`, `FINE`                         |
| `TestResult`       | `PASSED`, `FAILED`                                                       |

### Database rules

- **Exclusion constraints (`btree_gist`, on `lessons`):**
  - `lessons_no_instructor_overlap`: `EXCLUDE USING gist (instructor_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status IN ('SCHEDULED', 'COMPLETED', 'NO_SHOW'))`
  - `lessons_no_vehicle_overlap`: `EXCLUDE USING gist (vehicle_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status IN ('SCHEDULED', 'COMPLETED', 'NO_SHOW'))`
  - `lessons_no_learner_overlap`: `EXCLUDE USING gist (learner_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status IN ('SCHEDULED', 'COMPLETED', 'NO_SHOW'))`
- **CHECK constraints:**
  - `lessons_ends_after_starts`: `CHECK (ends_at > starts_at)` on `lessons`
  - `lessons_min_duration`: `CHECK (((ends_at - starts_at) >= '00:20:00'::interval))` on `lessons`
  - `enrollments_lessons_remaining_non_negative`: `CHECK (lessons_remaining >= 0)` on `enrollments`
  - `progress_notes_rating_range`: `CHECK (rating BETWEEN 1 AND 5)` on `progress_notes`
- **Unique keys:**
  - `invoices.number` (`invoices_number_key`)
  - `invoice_lines.lesson_id` (`invoice_lines_lesson_id_key`, nullable; ensures each extra lesson is billed once)
  - `progress_notes.lesson_id` (`progress_notes_lesson_id_key`)
  - `share_links.token` (`share_links_token_key`)
  - `enquiries.learner_id` (`enquiries_learner_id_key`)
  - `users.phone` (`users_phone_key`) and `users.email` (`users_email_key`, nullable)
  - `instructors.user_id` (`instructors_user_id_key`), `learners.user_id` (`learners_user_id_key`, nullable), `learners.phone` (`learners_phone_key`), `vehicles.registration` (`vehicles_registration_key`), and `courses.name` (`courses_name_key`)

## Exclusion constraints

```sql
ALTER TABLE lessons ADD CONSTRAINT lessons_no_instructor_overlap EXCLUDE USING gist (instructor_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status IN ('SCHEDULED','COMPLETED','NO_SHOW'));

ALTER TABLE lessons ADD CONSTRAINT lessons_no_vehicle_overlap EXCLUDE USING gist (vehicle_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status IN ('SCHEDULED','COMPLETED','NO_SHOW'));

ALTER TABLE lessons ADD CONSTRAINT lessons_no_learner_overlap EXCLUDE USING gist (learner_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status IN ('SCHEDULED','COMPLETED','NO_SHOW'));
```

This is why a 07:30 lesson is refused against a 07:00-07:45 lesson, and a 07:45 back-to-back is allowed.

## State machines

### Learner

```mermaid
stateDiagram-v2
    [*] --> PROSPECT
    PROSPECT --> ACTIVE : convert to enrollment
```

### Enrollment

```mermaid
stateDiagram-v2
    [*] --> ACTIVE
    ACTIVE --> COURSE_DONE : last credit used
    COURSE_DONE --> TEST_BOOKED : book licence test
    TEST_BOOKED --> PASSED : test passed
    TEST_BOOKED --> FAILED : test failed
    FAILED --> TEST_BOOKED : retake test
```

### Lesson

```mermaid
stateDiagram-v2
    [*] --> SCHEDULED
    SCHEDULED --> COMPLETED : mark completed
    SCHEDULED --> CANCELLED_FREE : cancel 3h or more before start
    SCHEDULED --> CANCELLED_LATE : cancel less than 3h before start
    SCHEDULED --> NO_SHOW : mark no-show
```

### Vehicle

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE
    AVAILABLE --> IN_SERVICE : move to service
    IN_SERVICE --> AVAILABLE : mark available
    AVAILABLE --> BREAKDOWN : report breakdown
    IN_SERVICE --> BREAKDOWN : report breakdown
    BREAKDOWN --> IN_SERVICE : start repair
```

### Invoice

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> ISSUED : issue and lock totals
    ISSUED --> PART_PAID : partial payment
    ISSUED --> PAID : full payment
    PART_PAID --> PART_PAID : partial payment
    PART_PAID --> PAID : final payment
```

## Request path

```mermaid
flowchart LR
    Browser["Browser"] --> Middleware["Middleware (session, role redirect)"]
    Middleware --> Route["Route handler (Zod)"]
    Route --> Service["Service (rules, one transaction)"]
    Service --> Postgres["Postgres (exclusion constraints, CHECKs, enums, FKs)"]
```

### Simultaneous booking sequence

```mermaid
sequenceDiagram
    participant A as Booking A
    participant B as Booking B
    participant API as POST /api/lessons
    participant Svc as bookLesson service
    participant DB as Postgres exclusion index

    par Simultaneous bookings for overlapping slot
        A->>API: POST lessons request A
        API->>Svc: bookLesson input A
        Svc->>DB: BEGIN and INSERT INTO lessons
    and
        B->>API: POST lessons request B
        API->>Svc: bookLesson input B
        Svc->>DB: BEGIN and INSERT INTO lessons
    end

    DB-->>Svc: Request A row inserted COMMIT
    Svc-->>API: Lesson DTO
    API-->>A: 201 Created

    DB-->>Svc: SQLSTATE 23P01 exclusion violation ROLLBACK
    Svc->>DB: Query clashing lesson outside aborted tx
    DB-->>Svc: clashingLessonId, startsAt, endsAt
    Svc-->>API: AppError LESSON_OVERLAP 409
    API-->>B: 409 LESSON_OVERLAP with clash details
```

## Demo credentials

All seeded accounts share the password `Clutch@123`:

| Role       | Phone        | Email                   | Person         |
| ---------- | ------------ | ----------------------- | -------------- |
| OWNER      | `9820000001` | `owner@firstgear.local` | Rajiv Chitale  |
| STAFF      | `9820000002` | `staff@firstgear.local` | Sneha Pawar    |
| INSTRUCTOR | `9820000101` | `meera@firstgear.local` | Meera Deshmukh |
| LEARNER    | `9820000201` | `aarav@firstgear.local` | Aarav Mehta    |

## How a new school starts

1. Start with an empty database (`npm run db:up` and `prisma migrate deploy`, no seed required).
2. Open `/setup` — guarded by a Postgres advisory lock so setup succeeds once (`201`) and returns `409` afterwards.
3. Enter school name, address, phone, optional GSTIN, and the first owner account (signed in automatically).
4. Review opening hours, closing time, and booking start step (15, 30, or 60 min) under school settings (`GET`/`PATCH /api/school`), and configure each instructor's custom `workStart` and `workEnd` hours under Users/Instructors.
5. Add courses, cars and scooters, instructors, and office staff (new users must change their temporary password on first login).

## Live updates

Booking, lesson, progress, vehicle, licence, invoice and enquiry changes are pushed over Server-Sent Events (`/api/events`) from an in-process event bus; each role only receives what it may see (owner and staff all, instructors their own lessons and affected vehicles, learners only their own); screens refetch through the normal API.

## Proof numbers

- Tests green: `Test Files 9 passed (9)`, `Tests 55 passed (55)` (`concurrency.test.ts`, `constraints.test.ts`, `contract.test.ts`, `duration.test.ts`, `events.test.ts`, `ops-features.test.ts`, `timing.test.ts`, `validation.test.ts`, `whatsapp.test.ts`)
- Concurrent overlapping bookings: `20 rounds of two overlapping bookings, 20 accepted, 20 refused, 0 double-bookings`
- `GET /api/lessons` (1-week window): `a one-week lesson query measured about 155 ms on 2,000+ seeded lessons in our latest run (the test allows up to 5 s so it is not flaky on slower laptops)`

## What is cut

- Practice-test engine (readiness comes from the last 3 instructor ratings all >= 4)
- Parent as a full account role (uses a read-only expiring share link instead)
- RTO form generation
- Simulator and theory-class scheduling
- External SMS/WhatsApp notifications (in-app alerts and reminders only)
- Automatic reassignment of a broken vehicle's lessons (staff move them manually)
- E-signature (deferred unless built after scope lock)
- Live updates across several servers — the event bus is single-process; multiple servers would need Postgres LISTEN/NOTIFY or a message broker.
