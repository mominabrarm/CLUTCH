-- CreateTable
CREATE TABLE "school_profiles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'FirstGear Driving School',
    "address" TEXT NOT NULL DEFAULT 'Pune',
    "phone" TEXT NOT NULL DEFAULT '9820000001',
    "email" TEXT,
    "gstin" TEXT,
    "open_time" TEXT NOT NULL DEFAULT '06:00',
    "close_time" TEXT NOT NULL DEFAULT '20:00',
    "slot_step_minutes" INTEGER NOT NULL DEFAULT 15,
    "morning_shift_end" TEXT NOT NULL DEFAULT '13:00',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "school_profiles_pkey" PRIMARY KEY ("id")
);
