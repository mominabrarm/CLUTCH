import bcrypt from "bcryptjs";
import type { Gender, InstructorStatus, Shift, VehicleStatus, VehicleType } from "@prisma/client";
import { prisma } from "@/lib/db";

const DEMO_PASSWORD = "Clutch@123";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function istDateAt(daysFromNow: number, hour: number, minute: number): Date {
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const utcMs =
    Date.UTC(
      nowIst.getUTCFullYear(),
      nowIst.getUTCMonth(),
      nowIst.getUTCDate() + daysFromNow,
      hour,
      minute,
      0,
      0
    ) - IST_OFFSET_MS;
  return new Date(utcMs);
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function sixMonthsMinusDaysAgo(daysUntilExpiry: number): Date {
  const target = new Date();
  target.setUTCMonth(target.getUTCMonth() - 6);
  target.setUTCDate(target.getUTCDate() + daysUntilExpiry);
  return target;
}

type InstructorSeed = {
  id: string;
  userId: string;
  name: string;
  phone: string;
  email: string;
  gender: Gender;
  shift: Shift;
  status: InstructorStatus;
};

const INSTRUCTOR_SEEDS: InstructorSeed[] = [
  {
    id: "inst-meera",
    userId: "user-inst-meera",
    name: "Meera Deshmukh",
    phone: "9820000101",
    email: "meera@firstgear.local",
    gender: "FEMALE",
    shift: "MORNING",
    status: "ACTIVE",
  },
  {
    id: "inst-vikram",
    userId: "user-inst-vikram",
    name: "Vikram Kulkarni",
    phone: "9820000102",
    email: "vikram@firstgear.local",
    gender: "MALE",
    shift: "MORNING",
    status: "ON_LEAVE",
  },
  {
    id: "inst-ananya",
    userId: "user-inst-ananya",
    name: "Ananya Joshi",
    phone: "9820000103",
    email: "ananya@firstgear.local",
    gender: "FEMALE",
    shift: "MORNING",
    status: "ACTIVE",
  },
  {
    id: "inst-suresh",
    userId: "user-inst-suresh",
    name: "Suresh Patil",
    phone: "9820000104",
    email: "suresh@firstgear.local",
    gender: "MALE",
    shift: "MORNING",
    status: "ACTIVE",
  },
  {
    id: "inst-rajesh",
    userId: "user-inst-rajesh",
    name: "Rajesh Nair",
    phone: "9820000105",
    email: "rajesh@firstgear.local",
    gender: "MALE",
    shift: "MORNING",
    status: "ACTIVE",
  },
  {
    id: "inst-priya",
    userId: "user-inst-priya",
    name: "Priya Gokhale",
    phone: "9820000106",
    email: "priya@firstgear.local",
    gender: "FEMALE",
    shift: "EVENING",
    status: "ACTIVE",
  },
  {
    id: "inst-rohan",
    userId: "user-inst-rohan",
    name: "Rohan Bhosale",
    phone: "9820000107",
    email: "rohan@firstgear.local",
    gender: "MALE",
    shift: "EVENING",
    status: "ACTIVE",
  },
  {
    id: "inst-kavita",
    userId: "user-inst-kavita",
    name: "Kavita Shinde",
    phone: "9820000108",
    email: "kavita@firstgear.local",
    gender: "FEMALE",
    shift: "EVENING",
    status: "ACTIVE",
  },
  {
    id: "inst-amit",
    userId: "user-inst-amit",
    name: "Amit Jadhav",
    phone: "9820000109",
    email: "amit@firstgear.local",
    gender: "MALE",
    shift: "EVENING",
    status: "ACTIVE",
  },
  {
    id: "inst-deepak",
    userId: "user-inst-deepak",
    name: "Deepak Sawant",
    phone: "9820000110",
    email: "deepak@firstgear.local",
    gender: "MALE",
    shift: "EVENING",
    status: "ACTIVE",
  },
];

type VehicleSeed = {
  id: string;
  registration: string;
  type: VehicleType;
  isDualControl: boolean;
  insuranceDueOn: Date;
  serviceDueOn: Date;
  status: VehicleStatus;
  hasOpenAlert: boolean;
};

function buildVehicles(): VehicleSeed[] {
  const cars: VehicleSeed[] = Array.from({ length: 12 }, (_, index) => {
    const num = index + 1;
    const isCar7 = num === 7;
    const isCar12 = num === 12;
    const insuranceDueOn = num === 4 ? daysFromNow(4) : daysFromNow(90 + num * 5);
    const serviceDueOn = num === 9 ? daysFromNow(5) : daysFromNow(60 + num * 4);
    let status: VehicleStatus = "AVAILABLE";
    if (isCar7) status = "BREAKDOWN";
    if (isCar12) status = "IN_SERVICE";

    return {
      id: `veh-car-${String(num).padStart(2, "0")}`,
      registration: `MH12FG01${String(num).padStart(2, "0")}`,
      type: "CAR",
      isDualControl: true,
      insuranceDueOn,
      serviceDueOn,
      status,
      hasOpenAlert: isCar7,
    };
  });

  const scooters: VehicleSeed[] = Array.from({ length: 6 }, (_, index) => {
    const num = index + 1;
    return {
      id: `veh-scooter-${String(num).padStart(2, "0")}`,
      registration: `MH12FG02${String(num).padStart(2, "0")}`,
      type: "SCOOTER",
      isDualControl: false,
      insuranceDueOn: daysFromNow(120 + num * 7),
      serviceDueOn: daysFromNow(75 + num * 5),
      status: "AVAILABLE",
      hasOpenAlert: false,
    };
  });

  return [...cars, ...scooters];
}

async function seedCoreUsers(passwordHash: string): Promise<void> {
  await prisma.user.upsert({
    where: { id: "user-owner" },
    update: { passwordHash, isActive: true, mustChangePassword: false },
    create: {
      id: "user-owner",
      name: "Rajiv Chitale",
      phone: "9820000001",
      email: "owner@firstgear.local",
      passwordHash,
      role: "OWNER",
      isActive: true,
      mustChangePassword: false,
    },
  });

  await prisma.user.upsert({
    where: { id: "user-staff" },
    update: { passwordHash, isActive: true, mustChangePassword: false },
    create: {
      id: "user-staff",
      name: "Sneha Pawar",
      phone: "9820000002",
      email: "staff@firstgear.local",
      passwordHash,
      role: "STAFF",
      isActive: true,
      mustChangePassword: false,
    },
  });
}

async function seedCourses(): Promise<void> {
  const courses = [
    {
      id: "course-car-complete",
      name: "Car Complete (LMV)",
      vehicleType: "CAR" as const,
      price: "6500.00",
      lessonCount: 20,
      lessonMinutes: 45,
      extraLessonPrice: "450.00",
      includesLicenceService: true,
    },
    {
      id: "course-car-basics",
      name: "Car Basics (LMV)",
      vehicleType: "CAR" as const,
      price: "4500.00",
      lessonCount: 12,
      lessonMinutes: 45,
      extraLessonPrice: "450.00",
      includesLicenceService: false,
    },
    {
      id: "course-scooter",
      name: "Two-Wheeler (MCWG)",
      vehicleType: "SCOOTER" as const,
      price: "3200.00",
      lessonCount: 15,
      lessonMinutes: 30,
      extraLessonPrice: "450.00",
      includesLicenceService: true,
    },
    {
      id: "course-refresher",
      name: "Refresher Course",
      vehicleType: "CAR" as const,
      price: "2800.00",
      lessonCount: 6,
      lessonMinutes: 60,
      extraLessonPrice: "450.00",
      includesLicenceService: false,
    },
  ];

  for (const course of courses) {
    await prisma.course.upsert({
      where: { id: course.id },
      update: course,
      create: course,
    });
  }
}

async function seedInstructors(passwordHash: string): Promise<void> {
  for (const inst of INSTRUCTOR_SEEDS) {
    await prisma.user.upsert({
      where: { id: inst.userId },
      update: {
        name: inst.name,
        phone: inst.phone,
        email: inst.email,
        passwordHash,
        isActive: true,
        mustChangePassword: false,
      },
      create: {
        id: inst.userId,
        name: inst.name,
        phone: inst.phone,
        email: inst.email,
        passwordHash,
        role: "INSTRUCTOR",
        isActive: true,
        mustChangePassword: false,
      },
    });

    await prisma.instructor.upsert({
      where: { id: inst.id },
      update: {
        name: inst.name,
        gender: inst.gender,
        shift: inst.shift,
        status: inst.status,
      },
      create: {
        id: inst.id,
        userId: inst.userId,
        name: inst.name,
        gender: inst.gender,
        shift: inst.shift,
        status: inst.status,
      },
    });
  }
}

async function seedVehicles(): Promise<void> {
  for (const vehicle of buildVehicles()) {
    await prisma.vehicle.upsert({
      where: { id: vehicle.id },
      update: vehicle,
      create: vehicle,
    });
  }
}

async function seedLearnersAndEnrollments(passwordHash: string): Promise<void> {
  await prisma.user.upsert({
    where: { id: "user-learner-aarav" },
    update: { passwordHash, isActive: true, mustChangePassword: false },
    create: {
      id: "user-learner-aarav",
      name: "Aarav Mehta",
      phone: "9820000201",
      email: "aarav@firstgear.local",
      passwordHash,
      role: "LEARNER",
      isActive: true,
      mustChangePassword: false,
    },
  });

  const learners = [
    {
      id: "learner-aarav",
      userId: "user-learner-aarav",
      status: "ACTIVE" as const,
      name: "Aarav Mehta",
      phone: "9820000201",
      address: "Kothrud, Pune",
      pickupAddress: "Paud Road, Kothrud",
      vehicleType: "CAR" as const,
      llrIssueDate: daysAgo(60),
      prefersWomanInstructor: false,
      documentsComplete: true,
      idProofPath: "uploads/aarav-id.pdf",
      addressProofPath: "uploads/aarav-address.pdf",
      photoPath: "uploads/aarav-photo.jpg",
    },
    {
      id: "learner-llr-20",
      userId: null,
      status: "ACTIVE" as const,
      name: "Riya Sharma",
      phone: "9820000202",
      address: "Baner, Pune",
      pickupAddress: "Baner High Street",
      vehicleType: "CAR" as const,
      llrIssueDate: daysAgo(20),
      prefersWomanInstructor: false,
      documentsComplete: true,
      idProofPath: "uploads/riya-id.pdf",
      addressProofPath: "uploads/riya-address.pdf",
      photoPath: "uploads/riya-photo.jpg",
    },
    {
      id: "learner-llr-31",
      userId: null,
      status: "ACTIVE" as const,
      name: "Siddharth Rao",
      phone: "9820000203",
      address: "Aundh, Pune",
      pickupAddress: "ITI Road, Aundh",
      vehicleType: "CAR" as const,
      llrIssueDate: daysAgo(31),
      prefersWomanInstructor: false,
      documentsComplete: true,
      idProofPath: "uploads/siddharth-id.pdf",
      addressProofPath: "uploads/siddharth-address.pdf",
      photoPath: "uploads/siddharth-photo.jpg",
    },
    {
      id: "learner-llr-190",
      userId: null,
      status: "ACTIVE" as const,
      name: "Neha Kulkarni",
      phone: "9820000204",
      address: "Viman Nagar, Pune",
      pickupAddress: "Symbiosis Road, Viman Nagar",
      vehicleType: "CAR" as const,
      llrIssueDate: daysAgo(190),
      prefersWomanInstructor: false,
      documentsComplete: true,
      idProofPath: "uploads/neha-id.pdf",
      addressProofPath: "uploads/neha-address.pdf",
      photoPath: "uploads/neha-photo.jpg",
    },
    {
      id: "learner-no-llr",
      userId: null,
      status: "ACTIVE" as const,
      name: "Karan Verma",
      phone: "9820000205",
      address: "Wakad, Pune",
      pickupAddress: "Datta Mandir Road, Wakad",
      vehicleType: "CAR" as const,
      llrIssueDate: null,
      prefersWomanInstructor: false,
      documentsComplete: false,
      idProofPath: "uploads/karan-id.pdf",
      addressProofPath: null,
      photoPath: null,
    },
    {
      id: "learner-expiring-3d",
      userId: null,
      status: "ACTIVE" as const,
      name: "Tanvi Joshi",
      phone: "9820000206",
      address: "Shivajinagar, Pune",
      pickupAddress: "FC Road, Shivajinagar",
      vehicleType: "CAR" as const,
      llrIssueDate: sixMonthsMinusDaysAgo(3),
      prefersWomanInstructor: false,
      documentsComplete: true,
      idProofPath: "uploads/tanvi-id.pdf",
      addressProofPath: "uploads/tanvi-address.pdf",
      photoPath: "uploads/tanvi-photo.jpg",
    },
    {
      id: "learner-prospect",
      userId: null,
      status: "PROSPECT" as const,
      name: "Isha Nair",
      phone: "9820000207",
      address: "Deccan, Pune",
      pickupAddress: "Law College Road, Deccan",
      vehicleType: "CAR" as const,
      llrIssueDate: null,
      prefersWomanInstructor: false,
      documentsComplete: false,
      idProofPath: null,
      addressProofPath: null,
      photoPath: null,
    },
    {
      id: "learner-prefers-woman",
      userId: null,
      status: "ACTIVE" as const,
      name: "Pooja Patwardhan",
      phone: "9820000208",
      address: "Karve Nagar, Pune",
      pickupAddress: "Cummins College Road",
      vehicleType: "SCOOTER" as const,
      llrIssueDate: daysAgo(40),
      prefersWomanInstructor: true,
      documentsComplete: true,
      idProofPath: "uploads/pooja-id.pdf",
      addressProofPath: "uploads/pooja-address.pdf",
      photoPath: "uploads/pooja-photo.jpg",
    },
    {
      id: "learner-meera-slot",
      userId: null,
      status: "ACTIVE" as const,
      name: "Devika Deshpande",
      phone: "9820000209",
      address: "Prabhat Road, Pune",
      pickupAddress: "Lane 7, Prabhat Road",
      vehicleType: "CAR" as const,
      llrIssueDate: daysAgo(45),
      prefersWomanInstructor: true,
      documentsComplete: true,
      idProofPath: "uploads/devika-id.pdf",
      addressProofPath: "uploads/devika-address.pdf",
      photoPath: "uploads/devika-photo.jpg",
    },
    {
      id: "learner-refresher",
      userId: null,
      status: "ACTIVE" as const,
      name: "Manoj Iyer",
      phone: "9820000210",
      address: "Hinjewadi, Pune",
      pickupAddress: "Phase 1, Hinjewadi",
      vehicleType: "CAR" as const,
      llrIssueDate: daysAgo(70),
      prefersWomanInstructor: false,
      documentsComplete: true,
      idProofPath: "uploads/manoj-id.pdf",
      addressProofPath: "uploads/manoj-address.pdf",
      photoPath: "uploads/manoj-photo.jpg",
    },
  ];

  for (const learner of learners) {
    await prisma.learner.upsert({
      where: { id: learner.id },
      update: learner,
      create: learner,
    });
  }

  const enrollments = [
    {
      id: "enr-aarav",
      learnerId: "learner-aarav",
      courseId: "course-car-complete",
      lessonsRemaining: 8,
      status: "ACTIVE" as const,
    },
    {
      id: "enr-llr-20",
      learnerId: "learner-llr-20",
      courseId: "course-car-complete",
      lessonsRemaining: 0,
      status: "COURSE_DONE" as const,
    },
    {
      id: "enr-llr-31",
      learnerId: "learner-llr-31",
      courseId: "course-car-complete",
      lessonsRemaining: 0,
      status: "COURSE_DONE" as const,
    },
    {
      id: "enr-llr-190",
      learnerId: "learner-llr-190",
      courseId: "course-car-complete",
      lessonsRemaining: 0,
      status: "COURSE_DONE" as const,
    },
    {
      id: "enr-no-llr",
      learnerId: "learner-no-llr",
      courseId: "course-car-basics",
      lessonsRemaining: 0,
      status: "COURSE_DONE" as const,
    },
    {
      id: "enr-expiring-3d",
      learnerId: "learner-expiring-3d",
      courseId: "course-car-basics",
      lessonsRemaining: 6,
      status: "ACTIVE" as const,
    },
    {
      id: "enr-prefers-woman",
      learnerId: "learner-prefers-woman",
      courseId: "course-scooter",
      lessonsRemaining: 10,
      status: "ACTIVE" as const,
    },
    {
      id: "enr-meera-slot",
      learnerId: "learner-meera-slot",
      courseId: "course-car-complete",
      lessonsRemaining: 16,
      status: "ACTIVE" as const,
    },
    {
      id: "enr-refresher",
      learnerId: "learner-refresher",
      courseId: "course-refresher",
      lessonsRemaining: 4,
      status: "ACTIVE" as const,
    },
  ];

  for (const enrollment of enrollments) {
    await prisma.enrollment.upsert({
      where: { id: enrollment.id },
      update: enrollment,
      create: enrollment,
    });
  }
}

async function seedLessonsAndNotes(): Promise<void> {
  for (let i = 1; i <= 12; i += 1) {
    const dayOffset = -14 + i;
    const lessonId = `lesson-aarav-${String(i).padStart(2, "0")}`;
    await prisma.lesson.upsert({
      where: { id: lessonId },
      update: {
        startsAt: istDateAt(dayOffset, 8, 0),
        endsAt: istDateAt(dayOffset, 8, 45),
        status: "COMPLETED",
      },
      create: {
        id: lessonId,
        learnerId: "learner-aarav",
        enrollmentId: "enr-aarav",
        instructorId: "inst-vikram",
        vehicleId: "veh-car-02",
        startsAt: istDateAt(dayOffset, 8, 0),
        endsAt: istDateAt(dayOffset, 8, 45),
        status: "COMPLETED",
        isTrial: false,
        isExtra: false,
        chargeAmount: "0.00",
        pickupAddress: "Paud Road, Kothrud",
      },
    });
  }

  const aaravNotes = [
    {
      id: "note-aarav-10",
      lessonId: "lesson-aarav-10",
      skills: ["clutch control", "gear shifts"],
      rating: 4,
      comment: "Smooth second-to-third gear shifts in city traffic.",
    },
    {
      id: "note-aarav-11",
      lessonId: "lesson-aarav-11",
      skills: ["hill start", "handbrake release"],
      rating: 5,
      comment: "Confident hill starts without rollback.",
    },
    {
      id: "note-aarav-12",
      lessonId: "lesson-aarav-12",
      skills: ["reverse parking", "mirror checks"],
      rating: 4,
      comment: "Parked cleanly inside marked bay on first try.",
    },
  ];

  for (const note of aaravNotes) {
    await prisma.progressNote.upsert({
      where: { id: note.id },
      update: note,
      create: note,
    });
  }

  const lessons = [
    {
      id: "lesson-meera-demo-0700",
      learnerId: "learner-meera-slot",
      enrollmentId: "enr-meera-slot",
      instructorId: "inst-meera",
      vehicleId: "veh-car-01",
      startsAt: istDateAt(1, 7, 0),
      endsAt: istDateAt(1, 7, 45),
      status: "SCHEDULED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Lane 7, Prabhat Road",
    },
    {
      id: "lesson-meera-today",
      learnerId: "learner-meera-slot",
      enrollmentId: "enr-meera-slot",
      instructorId: "inst-meera",
      vehicleId: "veh-car-01",
      startsAt: istDateAt(0, 7, 0),
      endsAt: istDateAt(0, 7, 45),
      status: "COMPLETED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Lane 7, Prabhat Road",
    },
    {
      id: "lesson-meera-prev-1",
      learnerId: "learner-meera-slot",
      enrollmentId: "enr-meera-slot",
      instructorId: "inst-meera",
      vehicleId: "veh-car-01",
      startsAt: istDateAt(-1, 7, 0),
      endsAt: istDateAt(-1, 7, 45),
      status: "COMPLETED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Lane 7, Prabhat Road",
    },
    {
      id: "lesson-meera-prev-2",
      learnerId: "learner-meera-slot",
      enrollmentId: "enr-meera-slot",
      instructorId: "inst-meera",
      vehicleId: "veh-car-01",
      startsAt: istDateAt(-3, 7, 0),
      endsAt: istDateAt(-3, 7, 45),
      status: "COMPLETED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Lane 7, Prabhat Road",
    },
    {
      id: "lesson-scooter-today",
      learnerId: "learner-prefers-woman",
      enrollmentId: "enr-prefers-woman",
      instructorId: "inst-ananya",
      vehicleId: "veh-scooter-01",
      startsAt: istDateAt(0, 9, 0),
      endsAt: istDateAt(0, 9, 30),
      status: "COMPLETED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Cummins College Road",
    },
    {
      id: "lesson-scooter-tomorrow",
      learnerId: "learner-prefers-woman",
      enrollmentId: "enr-prefers-woman",
      instructorId: "inst-ananya",
      vehicleId: "veh-scooter-01",
      startsAt: istDateAt(1, 9, 0),
      endsAt: istDateAt(1, 9, 30),
      status: "SCHEDULED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Cummins College Road",
    },
    {
      id: "lesson-scooter-day2",
      learnerId: "learner-prefers-woman",
      enrollmentId: "enr-prefers-woman",
      instructorId: "inst-ananya",
      vehicleId: "veh-scooter-01",
      startsAt: istDateAt(2, 9, 0),
      endsAt: istDateAt(2, 9, 30),
      status: "SCHEDULED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Cummins College Road",
    },
    {
      id: "lesson-prospect-trial",
      learnerId: "learner-prospect",
      enrollmentId: null,
      instructorId: "inst-priya",
      vehicleId: "veh-car-03",
      startsAt: istDateAt(1, 15, 0),
      endsAt: istDateAt(1, 15, 45),
      status: "SCHEDULED" as const,
      isTrial: true,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Law College Road, Deccan",
    },
    {
      id: "lesson-expiring-today",
      learnerId: "learner-expiring-3d",
      enrollmentId: "enr-expiring-3d",
      instructorId: "inst-rohan",
      vehicleId: "veh-car-04",
      startsAt: istDateAt(0, 13, 0),
      endsAt: istDateAt(0, 13, 45),
      status: "COMPLETED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "FC Road, Shivajinagar",
    },
    {
      id: "lesson-expiring-day2",
      learnerId: "learner-expiring-3d",
      enrollmentId: "enr-expiring-3d",
      instructorId: "inst-rohan",
      vehicleId: "veh-car-04",
      startsAt: istDateAt(2, 14, 0),
      endsAt: istDateAt(2, 14, 45),
      status: "SCHEDULED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "FC Road, Shivajinagar",
    },
    {
      id: "lesson-refresher-today",
      learnerId: "learner-refresher",
      enrollmentId: "enr-refresher",
      instructorId: "inst-suresh",
      vehicleId: "veh-car-05",
      startsAt: istDateAt(0, 10, 0),
      endsAt: istDateAt(0, 11, 0),
      status: "COMPLETED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Phase 1, Hinjewadi",
    },
    {
      id: "lesson-refresher-prev",
      learnerId: "learner-refresher",
      enrollmentId: "enr-refresher",
      instructorId: "inst-suresh",
      vehicleId: "veh-car-05",
      startsAt: istDateAt(-2, 10, 0),
      endsAt: istDateAt(-2, 11, 0),
      status: "COMPLETED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Phase 1, Hinjewadi",
    },
  ];

  for (const lesson of lessons) {
    await prisma.lesson.upsert({
      where: { id: lesson.id },
      update: lesson,
      create: lesson,
    });
  }
}

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await seedCoreUsers(passwordHash);
  await seedCourses();
  await seedInstructors(passwordHash);
  await seedVehicles();
  await seedLearnersAndEnrollments(passwordHash);
  await seedLessonsAndNotes();

  const credentials = [
    "Demo credentials (password for all: Clutch@123):",
    "  OWNER:      9820000001 / owner@firstgear.local",
    "  STAFF:      9820000002 / staff@firstgear.local",
    "  INSTRUCTOR: 9820000101 / meera@firstgear.local (Meera Deshmukh)",
    "  LEARNER:    9820000201 / aarav@firstgear.local (Aarav Mehta)",
    "",
  ].join("\n");

  process.stdout.write(credentials);
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
