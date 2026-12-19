# Clutch

Driving-school ERP for **FirstGear Driving School** (Pune), built for the Odoo x Make-A-Ton 9.0 hackathon.

## Problem

Enquiries get forgotten, the timetable is a whiteboard changed by phone, lesson progress lives in the instructor's head, learner's licence dates are missed, and nobody knows revenue or vehicle costs. Clutch enforces the school's core rules in PostgreSQL — not only in the UI — so the timetable cannot double-book, licence dates are never missed, and owner KPIs come directly from live SQL aggregates.

## Run in 4 commands

Copy `.env.example` to `.env` first (set `DATABASE_URL` and `JWT_SECRET`).

```bash
npm install
npm run db:up
npm run db:reset
npm run dev
```

Postgres 16 runs in Docker (`clutch-db`, database `clutch`, port `5434`). Run checks with `npm run lint`, `npm run typecheck`, and `npm test`.

## Phase 1 ERD

```mermaid
erDiagram
    User ||--o| Instructor : "has"
    User ||--o| Learner : "has"
    Learner ||--o{ Enrollment : "enrolls"
    Course ||--o{ Enrollment : "defines"
    Vehicle ||--o{ Enrollment : "test vehicle"
    Learner ||--o{ Lesson : "books"
    Enrollment ||--o{ Lesson : "covers"
    Instructor ||--o{ Lesson : "teaches"
    Vehicle ||--o{ Lesson : "uses"
    Lesson ||--o| ProgressNote : "records"

    User {
        string id PK
        string name
        string phone UK
        string email UK
        string password_hash
        Role role
        boolean is_active
        boolean must_change_password
        timestamptz created_at
        timestamptz updated_at
    }
    Instructor {
        string id PK
        string user_id FK
        string name
        Gender gender
        Shift shift
        InstructorStatus status
    }
    Vehicle {
        string id PK
        string registration UK
        VehicleType type
        boolean is_dual_control
        timestamptz insurance_due_on
        timestamptz service_due_on
        VehicleStatus status
        boolean has_open_alert
    }
    Course {
        string id PK
        string name UK
        VehicleType vehicle_type
        decimal price
        int lesson_count
        int lesson_minutes
        decimal extra_lesson_price
        boolean includes_licence_service
    }
    Learner {
        string id PK
        string user_id FK
        LearnerStatus status
        string name
        string phone UK
        string address
        string pickup_address
        VehicleType vehicle_type
        timestamptz llr_issue_date
        boolean prefers_woman_instructor
        boolean documents_complete
    }
    Enrollment {
        string id PK
        string learner_id FK
        string course_id FK
        int lessons_remaining
        EnrollmentStatus status
        timestamptz test_date
        string test_vehicle_id FK
    }
    Lesson {
        string id PK
        string learner_id FK
        string enrollment_id FK
        string instructor_id FK
        string vehicle_id FK
        timestamptz starts_at
        timestamptz ends_at
        LessonStatus status
        boolean is_trial
        boolean is_extra
        decimal charge_amount
        string pickup_address
    }
    ProgressNote {
        string id PK
        string lesson_id UK
        string_array skills
        int rating
        string comment
    }
```

## Demo credentials

All seeded accounts share the password `Clutch@123`:

| Role | Phone | Email | Person |
| --- | --- | --- | --- |
| OWNER | `9820000001` | `owner@firstgear.local` | Rajiv Chitale |
| STAFF | `9820000002` | `staff@firstgear.local` | Sneha Pawar |
| INSTRUCTOR | `9820000101` | `meera@firstgear.local` | Meera Deshmukh |
| LEARNER | `9820000201` | `aarav@firstgear.local` | Aarav Mehta |

## What is cut

- Practice-test engine (readiness comes from the last 3 instructor ratings all >= 4)
- Parent as a full account role (uses a read-only expiring share link instead, Phase 3)
- RTO form generation
- Simulator and theory-class scheduling
- External SMS/WhatsApp notifications (in-app alerts and reminders only)
- Automatic reassignment of a broken vehicle's lessons (staff move them manually)
- E-signature (deferred unless built after scope lock)
