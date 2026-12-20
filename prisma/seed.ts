import bcrypt from "bcryptjs";
import {
  Prisma,
  type EnquirySource,
  type EnquiryStatus,
  type Gender,
  type InstructorStatus,
  type InvoiceLineType,
  type VehicleCostType,
  type VehicleStatus,
  type VehicleType,
} from "@prisma/client";
import { prisma } from "@/lib/db";

const DEMO_PASSWORD = "Clutch@123";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const ZERO = new Prisma.Decimal("0");
const GST_RATE = new Prisma.Decimal("18");
const HUNDRED = new Prisma.Decimal("100");

function roundToNearest15Minutes(date: Date): Date {
  return new Date(Math.round(date.getTime() / FIFTEEN_MINUTES_MS) * FIFTEEN_MINUTES_MS);
}

function roundMoney(amount: Prisma.Decimal): Prisma.Decimal {
  return amount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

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
  return roundToNearest15Minutes(new Date(utcMs));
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
  workStart: string;
  workEnd: string;
  hourlyRate: string;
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
    workStart: "06:00",
    workEnd: "13:00",
    hourlyRate: "400.00",
    status: "ACTIVE",
  },
  {
    id: "inst-vikram",
    userId: "user-inst-vikram",
    name: "Vikram Kulkarni",
    phone: "9820000102",
    email: "vikram@firstgear.local",
    gender: "MALE",
    workStart: "07:00",
    workEnd: "15:00",
    hourlyRate: "380.00",
    status: "ON_LEAVE",
  },
  {
    id: "inst-ananya",
    userId: "user-inst-ananya",
    name: "Ananya Joshi",
    phone: "9820000103",
    email: "ananya@firstgear.local",
    gender: "FEMALE",
    workStart: "06:00",
    workEnd: "13:00",
    hourlyRate: "350.00",
    status: "ACTIVE",
  },
  {
    id: "inst-suresh",
    userId: "user-inst-suresh",
    name: "Suresh Patil",
    phone: "9820000104",
    email: "suresh@firstgear.local",
    gender: "MALE",
    workStart: "07:00",
    workEnd: "15:00",
    hourlyRate: "360.00",
    status: "ACTIVE",
  },
  {
    id: "inst-rajesh",
    userId: "user-inst-rajesh",
    name: "Rajesh Nair",
    phone: "9820000105",
    email: "rajesh@firstgear.local",
    gender: "MALE",
    workStart: "06:00",
    workEnd: "13:00",
    hourlyRate: "350.00",
    status: "ACTIVE",
  },
  {
    id: "inst-priya",
    userId: "user-inst-priya",
    name: "Priya Gokhale",
    phone: "9820000106",
    email: "priya@firstgear.local",
    gender: "FEMALE",
    workStart: "13:00",
    workEnd: "20:00",
    hourlyRate: "400.00",
    status: "ACTIVE",
  },
  {
    id: "inst-rohan",
    userId: "user-inst-rohan",
    name: "Rohan Bhosale",
    phone: "9820000107",
    email: "rohan@firstgear.local",
    gender: "MALE",
    workStart: "10:00",
    workEnd: "18:00",
    hourlyRate: "375.00",
    status: "ACTIVE",
  },
  {
    id: "inst-kavita",
    userId: "user-inst-kavita",
    name: "Kavita Shinde",
    phone: "9820000108",
    email: "kavita@firstgear.local",
    gender: "FEMALE",
    workStart: "10:00",
    workEnd: "18:00",
    hourlyRate: "350.00",
    status: "ACTIVE",
  },
  {
    id: "inst-amit",
    userId: "user-inst-amit",
    name: "Amit Jadhav",
    phone: "9820000109",
    email: "amit@firstgear.local",
    gender: "MALE",
    workStart: "13:00",
    workEnd: "20:00",
    hourlyRate: "360.00",
    status: "ACTIVE",
  },
  {
    id: "inst-deepak",
    userId: "user-inst-deepak",
    name: "Deepak Sawant",
    phone: "9820000110",
    email: "deepak@firstgear.local",
    gender: "MALE",
    workStart: "13:00",
    workEnd: "20:00",
    hourlyRate: "320.00",
    status: "ACTIVE",
  },
];

type VehicleSeed = {
  id: string;
  registration: string;
  nickname: string;
  makeModel: string;
  type: VehicleType;
  isDualControl: boolean;
  insuranceDueOn: Date;
  serviceDueOn: Date;
  status: VehicleStatus;
  hasOpenAlert: boolean;
  breakdownCount: number;
};

const CAR_MODELS = ["Maruti Swift Dzire", "Hyundai i20", "Tata Tiago", "Honda Amaze"];
const SCOOTER_MODELS = ["Honda Activa 6G", "TVS Jupiter"];

function buildVehicles(): VehicleSeed[] {
  const cars: VehicleSeed[] = Array.from({ length: 12 }, (_, index) => {
    const num = index + 1;
    const isCar7 = num === 7;
    const isCar12 = num === 12;
    const serviceDueOn = num === 9 ? daysFromNow(5) : daysFromNow(60 + num * 4);
    const insuranceDueOn = daysFromNow(90 + num * 5);
    let status: VehicleStatus = "AVAILABLE";
    if (isCar7) status = "BREAKDOWN";
    if (isCar12) status = "IN_SERVICE";

    return {
      id: `veh-car-${String(num).padStart(2, "0")}`,
      registration: `MH12FG01${String(num).padStart(2, "0")}`,
      nickname: `Car ${num}`,
      makeModel: CAR_MODELS[index % CAR_MODELS.length],
      type: "CAR",
      isDualControl: true,
      insuranceDueOn,
      serviceDueOn,
      status,
      hasOpenAlert: isCar7,
      breakdownCount: isCar7 ? 2 : 0,
    };
  });

  const scooters: VehicleSeed[] = Array.from({ length: 6 }, (_, index) => {
    const num = index + 1;
    const insuranceDueOn = num === 1 ? daysFromNow(6) : daysFromNow(120 + num * 7);
    return {
      id: `veh-scooter-${String(num).padStart(2, "0")}`,
      registration: `MH12FG02${String(num).padStart(2, "0")}`,
      nickname: `Scooter ${num}`,
      makeModel: SCOOTER_MODELS[index % SCOOTER_MODELS.length],
      type: "SCOOTER",
      isDualControl: false,
      insuranceDueOn,
      serviceDueOn: daysFromNow(75 + num * 5),
      status: "AVAILABLE",
      hasOpenAlert: false,
      breakdownCount: 0,
    };
  });

  return [...cars, ...scooters];
}

async function seedOwnerOnly(passwordHash: string): Promise<void> {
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
}

async function seedCoreUsers(passwordHash: string): Promise<void> {
  await seedOwnerOnly(passwordHash);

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
      id: "course-two-wheeler",
      name: "Two-Wheeler",
      vehicleType: "SCOOTER" as const,
      price: "3500.00",
      lessonCount: 10,
      lessonMinutes: 30,
      extraLessonPrice: "450.00",
      includesLicenceService: false,
    },
    {
      id: "course-car-learner",
      name: "Car Learner",
      vehicleType: "CAR" as const,
      price: "7500.00",
      lessonCount: 20,
      lessonMinutes: 45,
      extraLessonPrice: "450.00",
      includesLicenceService: false,
    },
    {
      id: "course-car-licence",
      name: "Car + Licence",
      vehicleType: "CAR" as const,
      price: "10500.00",
      lessonCount: 20,
      lessonMinutes: 45,
      extraLessonPrice: "450.00",
      includesLicenceService: true,
    },
    {
      id: "course-refresher",
      name: "Refresher",
      vehicleType: "CAR" as const,
      price: "700.00",
      lessonCount: 1,
      lessonMinutes: 60,
      extraLessonPrice: "700.00",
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
        workStart: inst.workStart,
        workEnd: inst.workEnd,
        hourlyRate: new Prisma.Decimal(inst.hourlyRate),
        status: inst.status,
      },
      create: {
        id: inst.id,
        userId: inst.userId,
        name: inst.name,
        gender: inst.gender,
        workStart: inst.workStart,
        workEnd: inst.workEnd,
        hourlyRate: new Prisma.Decimal(inst.hourlyRate),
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
      id: "learner-dues",
      userId: null,
      status: "ACTIVE" as const,
      name: "Omkar Kale",
      phone: "9820000211",
      address: "Kalyani Nagar, Pune",
      pickupAddress: "Central Avenue, Kalyani Nagar",
      vehicleType: "CAR" as const,
      llrIssueDate: daysAgo(45),
      prefersWomanInstructor: false,
      documentsComplete: true,
      idProofPath: "uploads/omkar-id.pdf",
      addressProofPath: "uploads/omkar-address.pdf",
      photoPath: "uploads/omkar-photo.jpg",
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
      id: "learner-enq-new",
      userId: null,
      status: "PROSPECT" as const,
      name: "Aditi Chavan",
      phone: "9820000212",
      address: "Hadapsar, Pune",
      pickupAddress: "Magarpatta City",
      vehicleType: "SCOOTER" as const,
      llrIssueDate: null,
      prefersWomanInstructor: true,
      documentsComplete: false,
      idProofPath: null,
      addressProofPath: null,
      photoPath: null,
    },
    {
      id: "learner-enq-lost",
      userId: null,
      status: "PROSPECT" as const,
      name: "Varun Desai",
      phone: "9820000213",
      address: "Pimpri, Pune",
      pickupAddress: "Pimpri Chowk",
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
    {
      id: "learner-pass-first",
      userId: null,
      status: "ACTIVE" as const,
      name: "Gauri Phadke",
      phone: "9820000214",
      address: "Erandwane, Pune",
      pickupAddress: "Karve Statue",
      vehicleType: "SCOOTER" as const,
      llrIssueDate: daysAgo(55),
      prefersWomanInstructor: true,
      documentsComplete: true,
      idProofPath: "uploads/gauri-id.pdf",
      addressProofPath: "uploads/gauri-address.pdf",
      photoPath: "uploads/gauri-photo.jpg",
    },
    {
      id: "learner-pass-retry",
      userId: null,
      status: "ACTIVE" as const,
      name: "Nikhil Salunkhe",
      phone: "9820000215",
      address: "Swargate, Pune",
      pickupAddress: "Saras Baug Road",
      vehicleType: "CAR" as const,
      llrIssueDate: daysAgo(65),
      prefersWomanInstructor: false,
      documentsComplete: true,
      idProofPath: "uploads/nikhil-id.pdf",
      addressProofPath: "uploads/nikhil-address.pdf",
      photoPath: "uploads/nikhil-photo.jpg",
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
      courseId: "course-car-learner",
      lessonsRemaining: 7,
      status: "ACTIVE" as const,
    },
    {
      id: "enr-llr-20",
      learnerId: "learner-llr-20",
      courseId: "course-car-learner",
      lessonsRemaining: 0,
      status: "COURSE_DONE" as const,
    },
    {
      id: "enr-llr-31",
      learnerId: "learner-llr-31",
      courseId: "course-car-licence",
      lessonsRemaining: 0,
      status: "COURSE_DONE" as const,
    },
    {
      id: "enr-llr-190",
      learnerId: "learner-llr-190",
      courseId: "course-car-learner",
      lessonsRemaining: 0,
      status: "COURSE_DONE" as const,
    },
    {
      id: "enr-no-llr",
      learnerId: "learner-no-llr",
      courseId: "course-car-learner",
      lessonsRemaining: 0,
      status: "COURSE_DONE" as const,
    },
    {
      id: "enr-dues",
      learnerId: "learner-dues",
      courseId: "course-car-licence",
      lessonsRemaining: 0,
      status: "COURSE_DONE" as const,
    },
    {
      id: "enr-expiring-3d",
      learnerId: "learner-expiring-3d",
      courseId: "course-car-learner",
      lessonsRemaining: 6,
      status: "ACTIVE" as const,
    },
    {
      id: "enr-prefers-woman",
      learnerId: "learner-prefers-woman",
      courseId: "course-two-wheeler",
      lessonsRemaining: 7,
      status: "ACTIVE" as const,
    },
    {
      id: "enr-meera-slot",
      learnerId: "learner-meera-slot",
      courseId: "course-car-licence",
      lessonsRemaining: 16,
      status: "ACTIVE" as const,
    },
    {
      id: "enr-refresher",
      learnerId: "learner-refresher",
      courseId: "course-refresher",
      lessonsRemaining: 0,
      status: "ACTIVE" as const,
    },
    {
      id: "enr-pass-first",
      learnerId: "learner-pass-first",
      courseId: "course-two-wheeler",
      lessonsRemaining: 0,
      status: "PASSED" as const,
    },
    {
      id: "enr-pass-retry",
      learnerId: "learner-pass-retry",
      courseId: "course-car-licence",
      lessonsRemaining: 0,
      status: "PASSED" as const,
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

  const lateCancelStartsAt = roundToNearest15Minutes(new Date(Date.now() + 2 * 60 * 60 * 1000));
  const lateCancelEndsAt = new Date(lateCancelStartsAt.getTime() + 45 * 60 * 1000);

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
      isExtra: true,
      chargeAmount: "700.00",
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
    {
      id: "lesson-dues-extra",
      learnerId: "learner-dues",
      enrollmentId: "enr-dues",
      instructorId: "inst-rajesh",
      vehicleId: "veh-car-06",
      startsAt: istDateAt(-4, 11, 0),
      endsAt: istDateAt(-4, 11, 45),
      status: "COMPLETED" as const,
      isTrial: false,
      isExtra: true,
      chargeAmount: "450.00",
      pickupAddress: "Central Avenue, Kalyani Nagar",
    },
    {
      id: "lesson-late-cancel-demo",
      learnerId: "learner-aarav",
      enrollmentId: "enr-aarav",
      instructorId:
        new Date(lateCancelStartsAt.getTime() + IST_OFFSET_MS).getUTCHours() < 13
          ? "inst-rajesh"
          : "inst-amit",
      vehicleId: "veh-car-08",
      startsAt: lateCancelStartsAt,
      endsAt: lateCancelEndsAt,
      status: "SCHEDULED" as const,
      isTrial: false,
      isExtra: false,
      chargeAmount: "0.00",
      pickupAddress: "Paud Road, Kothrud",
    },
    {
      id: "lesson-rajesh-tomorrow-leave",
      learnerId: "learner-dues",
      enrollmentId: "enr-dues",
      instructorId: "inst-rajesh",
      vehicleId: "veh-car-06",
      startsAt: istDateAt(1, 10, 0),
      endsAt: istDateAt(1, 10, 45),
      status: "SCHEDULED" as const,
      isTrial: false,
      isExtra: true,
      chargeAmount: "450.00",
      pickupAddress: "Central Avenue, Kalyani Nagar",
    },
    {
      id: "lesson-car7-rescue-1",
      learnerId: "learner-llr-20",
      enrollmentId: "enr-llr-20",
      instructorId: "inst-suresh",
      vehicleId: "veh-car-07",
      startsAt: istDateAt(1, 11, 0),
      endsAt: istDateAt(1, 11, 45),
      status: "SCHEDULED" as const,
      isTrial: false,
      isExtra: true,
      chargeAmount: "450.00",
      pickupAddress: "Baner High Street",
    },
    {
      id: "lesson-car7-rescue-2",
      learnerId: "learner-dues",
      enrollmentId: "enr-dues",
      instructorId: "inst-amit",
      vehicleId: "veh-car-07",
      startsAt: istDateAt(2, 16, 0),
      endsAt: istDateAt(2, 16, 45),
      status: "SCHEDULED" as const,
      isTrial: false,
      isExtra: true,
      chargeAmount: "450.00",
      pickupAddress: "Central Avenue, Kalyani Nagar",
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

const BULK_LEARNER_NAMES = [
  "Atharva Apte",
  "Prachi Ranade",
  "Sanket Karve",
  "Madhura Tilak",
  "Chinmay Sathe",
  "Shruti Oak",
  "Tejas Limaye",
  "Pallavi Parchure",
  "Kedar Bapat",
  "Mrunal Gadgil",
  "Akshay Kelkar",
  "Ketaki Godbole",
  "Sagar Marathe",
  "Sayali Sane",
  "Ninad Paranjape",
  "Rohini Vaidya",
  "Tushar Pendse",
  "Mugdha Phanse",
  "Yash Bhave",
  "Ashwini Lele",
  "Abhishek Nene",
  "Sonali Damle",
  "Vivek Kher",
  "Gayatri Gupte",
  "Swapnil Tambe",
  "Prajakta Ogale",
  "Hrishikesh Purohit",
  "Supriya Agashe",
  "Nachiket Modak",
  "Manasi Athavale",
  "Amey Barve",
  "Vaibhavi Dandekar",
  "Mihir Deodhar",
  "Chaitrali Dixit",
  "Saurabh Inamdar",
  "Anuja Jawale",
  "Mayur Karandikar",
  "Revati Ketkar",
  "Mandar Khare",
  "Rasika Kirloskar",
  "Pratik Koranne",
  "Shweta Laghate",
  "Kaustubh Mahajan",
  "Snehal Moghe",
  "Aditya Mone",
] as const;

async function seedBulkHistory(): Promise<number> {
  const activeInstructors = [
    { id: "inst-meera", vehicleId: "veh-car-01", type: "CAR" as const, hours: [6, 7, 8, 9, 10] },
    {
      id: "inst-ananya",
      vehicleId: "veh-scooter-01",
      type: "SCOOTER" as const,
      hours: [6, 7, 8, 9, 10],
    },
    { id: "inst-suresh", vehicleId: "veh-car-05", type: "CAR" as const, hours: [7, 8, 9, 10, 11] },
    { id: "inst-rajesh", vehicleId: "veh-car-06", type: "CAR" as const, hours: [6, 7, 8, 9, 10] },
    {
      id: "inst-priya",
      vehicleId: "veh-car-03",
      type: "CAR" as const,
      hours: [13, 14, 15, 16, 17],
    },
    {
      id: "inst-rohan",
      vehicleId: "veh-car-04",
      type: "CAR" as const,
      hours: [13, 14, 15, 16, 17],
    },
    {
      id: "inst-kavita",
      vehicleId: "veh-scooter-02",
      type: "SCOOTER" as const,
      hours: [13, 14, 15, 16, 17],
    },
    { id: "inst-amit", vehicleId: "veh-car-08", type: "CAR" as const, hours: [13, 14, 15, 16, 17] },
    {
      id: "inst-deepak",
      vehicleId: "veh-scooter-03",
      type: "SCOOTER" as const,
      hours: [13, 14, 15, 16, 17],
    },
  ];

  const bulkLearners: Array<{
    id: string;
    name: string;
    phone: string;
    vehicleType: VehicleType;
    status: "ACTIVE";
    llrIssueDate: Date;
  }> = [];
  const bulkEnrollments: Array<{
    id: string;
    learnerId: string;
    courseId: string;
    lessonsRemaining: number;
    status: "ACTIVE";
  }> = [];

  for (let idx = 0; idx < activeInstructors.length; idx += 1) {
    const inst = activeInstructors[idx];
    if (!inst) continue;
    const courseId = inst.type === "SCOOTER" ? "course-two-wheeler" : "course-car-learner";
    for (let slotIdx = 0; slotIdx < 5; slotIdx += 1) {
      const learnerNum = idx * 5 + slotIdx + 1;
      const padded = String(learnerNum).padStart(2, "0");
      const name = BULK_LEARNER_NAMES[learnerNum - 1] ?? `Rutuja Chitnis ${padded}`;
      bulkLearners.push({
        id: `bulk-learner-${padded}`,
        name,
        phone: `98210000${padded}`,
        vehicleType: inst.type,
        status: "ACTIVE",
        llrIssueDate: daysAgo(90),
      });
      bulkEnrollments.push({
        id: `bulk-enr-${padded}`,
        learnerId: `bulk-learner-${padded}`,
        courseId,
        lessonsRemaining: 5,
        status: "ACTIVE",
      });
    }
  }

  for (const learner of bulkLearners) {
    await prisma.learner.upsert({
      where: { id: learner.id },
      update: { name: learner.name },
      create: learner,
    });
  }
  await prisma.enrollment.createMany({ data: bulkEnrollments, skipDuplicates: true });

  const bulkLessons: Prisma.LessonCreateManyInput[] = [];
  for (let dayOffset = -60; dayOffset <= -15; dayOffset += 1) {
    for (let instIdx = 0; instIdx < activeInstructors.length; instIdx += 1) {
      const inst = activeInstructors[instIdx];
      if (!inst) continue;
      const minutes = inst.type === "SCOOTER" ? 30 : 45;
      for (let slotIdx = 0; slotIdx < inst.hours.length; slotIdx += 1) {
        const hour = inst.hours[slotIdx];
        if (hour === undefined) continue;
        const learnerNum = instIdx * 5 + slotIdx + 1;
        const padded = String(learnerNum).padStart(2, "0");
        bulkLessons.push({
          id: `bulk-lesson-d${Math.abs(dayOffset)}-i${instIdx}-s${slotIdx}`,
          learnerId: `bulk-learner-${padded}`,
          enrollmentId: `bulk-enr-${padded}`,
          instructorId: inst.id,
          vehicleId: inst.vehicleId,
          startsAt: istDateAt(dayOffset, hour, 0),
          endsAt: istDateAt(dayOffset, hour, minutes),
          status: "COMPLETED",
          isTrial: false,
          isExtra: false,
          chargeAmount: "0.00",
        });
      }
    }
  }

  await prisma.lesson.createMany({ data: bulkLessons, skipDuplicates: true });
  return bulkLessons.length;
}

async function seedEnquiries(): Promise<void> {
  const enquiries: Array<{
    id: string;
    learnerId: string;
    source: EnquirySource;
    status: EnquiryStatus;
    lostReason: string | null;
  }> = [
    {
      id: "enq-new",
      learnerId: "learner-enq-new",
      source: "CALL",
      status: "NEW",
      lostReason: null,
    },
    {
      id: "enq-trial",
      learnerId: "learner-prospect",
      source: "WHATSAPP",
      status: "TRIAL_BOOKED",
      lostReason: null,
    },
    {
      id: "enq-converted",
      learnerId: "learner-aarav",
      source: "WALK_IN",
      status: "CONVERTED",
      lostReason: null,
    },
    {
      id: "enq-lost",
      learnerId: "learner-enq-lost",
      source: "CALL",
      status: "LOST",
      lostReason: "Relocated to another city",
    },
  ];

  for (const enquiry of enquiries) {
    await prisma.enquiry.upsert({
      where: { id: enquiry.id },
      update: enquiry,
      create: enquiry,
    });
  }
}

type InvoiceSeedLine = {
  id: string;
  lessonId: string | null;
  lineType: InvoiceLineType;
  description: string;
  quantity: number;
  unitPrice: string;
  isTaxable: boolean;
};

async function upsertInvoiceWithTotals(params: {
  id: string;
  number: string;
  enrollmentId: string;
  status: "DRAFT" | "ISSUED" | "PART_PAID" | "PAID";
  issuedAt: Date | null;
  lines: InvoiceSeedLine[];
  payments: Array<{ id: string; amount: string; method: "CASH" | "CARD" | "UPI"; paidAt: Date }>;
}): Promise<void> {
  let taxableSubtotal = ZERO;
  let gstTotal = ZERO;
  let govtFeeTotal = ZERO;

  const computedLines = params.lines.map((line) => {
    const unitPrice = roundMoney(new Prisma.Decimal(line.unitPrice));
    const baseAmount = roundMoney(unitPrice.mul(line.quantity));
    const gstRate = line.isTaxable ? GST_RATE : ZERO;
    const gstAmount = line.isTaxable ? roundMoney(baseAmount.mul(GST_RATE).div(HUNDRED)) : ZERO;
    const lineTotal = roundMoney(baseAmount.plus(gstAmount));

    if (line.isTaxable) {
      taxableSubtotal = taxableSubtotal.plus(baseAmount);
      gstTotal = gstTotal.plus(gstAmount);
    } else {
      govtFeeTotal = govtFeeTotal.plus(baseAmount);
    }

    return {
      id: line.id,
      lessonId: line.lessonId,
      lineType: line.lineType,
      description: line.description,
      quantity: line.quantity,
      unitPrice,
      isTaxable: line.isTaxable,
      gstRate,
      gstAmount,
      lineTotal,
    };
  });

  const roundedTaxable = roundMoney(taxableSubtotal);
  const roundedGst = roundMoney(gstTotal);
  const roundedGovt = roundMoney(govtFeeTotal);
  const grandTotal = roundMoney(roundedTaxable.plus(roundedGst).plus(roundedGovt));

  await prisma.invoice.upsert({
    where: { id: params.id },
    update: {
      number: params.number,
      enrollmentId: params.enrollmentId,
      status: params.status,
      issuedAt: params.issuedAt,
      taxableSubtotal: roundedTaxable,
      gstTotal: roundedGst,
      govtFeeTotal: roundedGovt,
      grandTotal,
    },
    create: {
      id: params.id,
      number: params.number,
      enrollmentId: params.enrollmentId,
      status: params.status,
      issuedAt: params.issuedAt,
      taxableSubtotal: roundedTaxable,
      gstTotal: roundedGst,
      govtFeeTotal: roundedGovt,
      grandTotal,
    },
  });

  for (const line of computedLines) {
    await prisma.invoiceLine.upsert({
      where: { id: line.id },
      update: { ...line, invoiceId: params.id },
      create: { ...line, invoiceId: params.id },
    });
  }

  for (const payment of params.payments) {
    await prisma.payment.upsert({
      where: { id: payment.id },
      update: {
        invoiceId: params.id,
        amount: roundMoney(new Prisma.Decimal(payment.amount)),
        method: payment.method,
        paidAt: payment.paidAt,
      },
      create: {
        id: payment.id,
        invoiceId: params.id,
        amount: roundMoney(new Prisma.Decimal(payment.amount)),
        method: payment.method,
        paidAt: payment.paidAt,
      },
    });
  }
}

async function seedInvoicesAndPayments(): Promise<void> {
  await upsertInvoiceWithTotals({
    id: "inv-seed-paid-llr31",
    number: "INV-SEED-0001",
    enrollmentId: "enr-llr-31",
    status: "PAID",
    issuedAt: daysAgo(15),
    lines: [
      {
        id: "invl-0001-course",
        lessonId: null,
        lineType: "COURSE_FEE",
        description: "Car + Licence fee",
        quantity: 1,
        unitPrice: "10500.00",
        isTaxable: true,
      },
      {
        id: "invl-0001-govt",
        lessonId: null,
        lineType: "GOVT_FEE",
        description: "Government licence fee",
        quantity: 1,
        unitPrice: "500.00",
        isTaxable: false,
      },
    ],
    payments: [
      { id: "pay-0001-upi", amount: "8000.00", method: "UPI", paidAt: daysAgo(2) },
      { id: "pay-0001-cash", amount: "4890.00", method: "CASH", paidAt: daysAgo(0) },
    ],
  });

  await upsertInvoiceWithTotals({
    id: "inv-seed-paid-llr20",
    number: "INV-SEED-0002",
    enrollmentId: "enr-llr-20",
    status: "PAID",
    issuedAt: daysAgo(12),
    lines: [
      {
        id: "invl-0002-course",
        lessonId: null,
        lineType: "COURSE_FEE",
        description: "Car Learner fee",
        quantity: 1,
        unitPrice: "7500.00",
        isTaxable: true,
      },
    ],
    payments: [{ id: "pay-0002-card", amount: "8850.00", method: "CARD", paidAt: daysAgo(5) }],
  });

  await upsertInvoiceWithTotals({
    id: "inv-seed-paid-llr190",
    number: "INV-SEED-0003",
    enrollmentId: "enr-llr-190",
    status: "PAID",
    issuedAt: daysAgo(25),
    lines: [
      {
        id: "invl-0003-course",
        lessonId: null,
        lineType: "COURSE_FEE",
        description: "Car Learner fee",
        quantity: 1,
        unitPrice: "7500.00",
        isTaxable: true,
      },
    ],
    payments: [{ id: "pay-0003-upi", amount: "8850.00", method: "UPI", paidAt: daysAgo(20) }],
  });

  await upsertInvoiceWithTotals({
    id: "inv-seed-partpaid-dues",
    number: "INV-SEED-0004",
    enrollmentId: "enr-dues",
    status: "PART_PAID",
    issuedAt: daysAgo(10),
    lines: [
      {
        id: "invl-0004-course",
        lessonId: null,
        lineType: "COURSE_FEE",
        description: "Car + Licence fee",
        quantity: 1,
        unitPrice: "10500.00",
        isTaxable: true,
      },
      {
        id: "invl-0004-extra",
        lessonId: "lesson-dues-extra",
        lineType: "EXTRA_LESSON",
        description: "Extra lesson",
        quantity: 1,
        unitPrice: "450.00",
        isTaxable: true,
      },
    ],
    payments: [{ id: "pay-0004-cash", amount: "5000.00", method: "CASH", paidAt: daysAgo(3) }],
  });

  await upsertInvoiceWithTotals({
    id: "inv-seed-issued-aarav",
    number: "INV-SEED-0005",
    enrollmentId: "enr-aarav",
    status: "ISSUED",
    issuedAt: daysAgo(1),
    lines: [
      {
        id: "invl-0005-course",
        lessonId: null,
        lineType: "COURSE_FEE",
        description: "Car Learner fee",
        quantity: 1,
        unitPrice: "7500.00",
        isTaxable: true,
      },
    ],
    payments: [],
  });

  await upsertInvoiceWithTotals({
    id: "inv-seed-draft-refresher",
    number: "INV-SEED-0006",
    enrollmentId: "enr-refresher",
    status: "DRAFT",
    issuedAt: null,
    lines: [
      {
        id: "invl-0006-course",
        lessonId: null,
        lineType: "COURSE_FEE",
        description: "Refresher fee",
        quantity: 1,
        unitPrice: "700.00",
        isTaxable: true,
      },
      {
        id: "invl-0006-extra",
        lessonId: "lesson-refresher-today",
        lineType: "REFRESHER",
        description: "Refresher lesson",
        quantity: 1,
        unitPrice: "700.00",
        isTaxable: true,
      },
    ],
    payments: [],
  });
}

async function seedVehicleCosts(): Promise<void> {
  const costs: Array<{
    id: string;
    vehicleId: string;
    type: VehicleCostType;
    amount: string;
    occurredAt: Date;
    note: string;
    tracedLessonId: string | null;
  }> = [
    {
      id: "cost-fuel-car01",
      vehicleId: "veh-car-01",
      type: "FUEL",
      amount: "2400.00",
      occurredAt: daysAgo(0),
      note: "Full petrol tank",
      tracedLessonId: null,
    },
    {
      id: "cost-service-car02",
      vehicleId: "veh-car-02",
      type: "SERVICE",
      amount: "4500.00",
      occurredAt: daysAgo(3),
      note: "Periodic oil and brake pad service",
      tracedLessonId: null,
    },
    {
      id: "cost-insurance-car03",
      vehicleId: "veh-car-03",
      type: "INSURANCE",
      amount: "11800.00",
      occurredAt: daysAgo(12),
      note: "Annual comprehensive renewal",
      tracedLessonId: null,
    },
    {
      id: "cost-repair-car07",
      vehicleId: "veh-car-07",
      type: "REPAIR",
      amount: "6200.00",
      occurredAt: daysAgo(1),
      note: "Starter motor replacement after breakdown",
      tracedLessonId: null,
    },
    {
      id: "cost-fine-car01",
      vehicleId: "veh-car-01",
      type: "FINE",
      amount: "1000.00",
      occurredAt: istDateAt(-1, 7, 20),
      note: "Signal jump e-challan on Prabhat Road",
      tracedLessonId: "lesson-meera-prev-1",
    },
  ];

  for (const cost of costs) {
    await prisma.vehicleCost.upsert({
      where: { id: cost.id },
      update: {
        ...cost,
        amount: roundMoney(new Prisma.Decimal(cost.amount)),
      },
      create: {
        ...cost,
        amount: roundMoney(new Prisma.Decimal(cost.amount)),
      },
    });
  }
}

async function seedLicenceTests(): Promise<void> {
  const tests = [
    {
      id: "test-first-pass",
      learnerId: "learner-pass-first",
      enrollmentId: "enr-pass-first",
      vehicleId: "veh-scooter-01",
      testDate: daysAgo(10),
      attemptNumber: 1,
      result: "PASSED" as const,
    },
    {
      id: "test-retry-fail",
      learnerId: "learner-pass-retry",
      enrollmentId: "enr-pass-retry",
      vehicleId: "veh-car-01",
      testDate: daysAgo(18),
      attemptNumber: 1,
      result: "FAILED" as const,
    },
    {
      id: "test-retry-pass",
      learnerId: "learner-pass-retry",
      enrollmentId: "enr-pass-retry",
      vehicleId: "veh-car-01",
      testDate: daysAgo(5),
      attemptNumber: 2,
      result: "PASSED" as const,
    },
  ];

  for (const test of tests) {
    await prisma.licenceTest.upsert({
      where: { id: test.id },
      update: test,
      create: test,
    });
  }
}

async function seedShareLink(): Promise<void> {
  await prisma.shareLink.upsert({
    where: { id: "share-aarav-demo" },
    update: {
      expiresAt: daysFromNow(30),
    },
    create: {
      id: "share-aarav-demo",
      learnerId: "learner-aarav",
      token: "demo-aarav-progress-token",
      expiresAt: daysFromNow(30),
    },
  });
}

const SAMPLE_PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n", "utf8");
const SAMPLE_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64"
);
const SAMPLE_SIGNATURE_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

async function seedDocumentsAndSignatures(): Promise<void> {
  const completeLearnerIds = [
    { learnerId: "learner-aarav", enrollmentId: "enr-aarav" },
    { learnerId: "learner-llr-20", enrollmentId: "enr-llr-20" },
    { learnerId: "learner-llr-31", enrollmentId: "enr-llr-31" },
    { learnerId: "learner-llr-190", enrollmentId: "enr-llr-190" },
    { learnerId: "learner-dues", enrollmentId: "enr-dues" },
    { learnerId: "learner-expiring-3d", enrollmentId: "enr-expiring-3d" },
    { learnerId: "learner-prefers-woman", enrollmentId: "enr-prefers-woman" },
    { learnerId: "learner-meera-slot", enrollmentId: "enr-meera-slot" },
    { learnerId: "learner-refresher", enrollmentId: "enr-refresher" },
    { learnerId: "learner-pass-first", enrollmentId: "enr-pass-first" },
    { learnerId: "learner-pass-retry", enrollmentId: "enr-pass-retry" },
  ];

  for (const item of completeLearnerIds) {
    const docs = [
      {
        type: "ID_PROOF" as const,
        fileName: `${item.learnerId}-id.pdf`,
        mimeType: "application/pdf",
        bytes: SAMPLE_PDF_BYTES,
      },
      {
        type: "ADDRESS_PROOF" as const,
        fileName: `${item.learnerId}-address.pdf`,
        mimeType: "application/pdf",
        bytes: SAMPLE_PDF_BYTES,
      },
      {
        type: "PHOTO" as const,
        fileName: `${item.learnerId}-photo.png`,
        mimeType: "image/png",
        bytes: SAMPLE_PNG_BYTES,
      },
    ];
    for (const doc of docs) {
      await prisma.learnerDocument.upsert({
        where: { learnerId_type: { learnerId: item.learnerId, type: doc.type } },
        update: {
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          bytes: doc.bytes,
          uploadedById: "user-staff",
        },
        create: {
          learnerId: item.learnerId,
          type: doc.type,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          bytes: doc.bytes,
          uploadedById: "user-staff",
        },
      });
    }
    await prisma.enrollment.update({
      where: { id: item.enrollmentId },
      data: {
        signatureDataUrl: SAMPLE_SIGNATURE_DATA_URL,
        signedAt: daysAgo(14),
      },
    });
    await prisma.learner.update({
      where: { id: item.learnerId },
      data: { documentsComplete: true },
    });
  }

  // Leave Karan Verma (learner-no-llr) with only ID proof so Documents pending shows clearly.
  await prisma.learnerDocument.upsert({
    where: { learnerId_type: { learnerId: "learner-no-llr", type: "ID_PROOF" } },
    update: {
      fileName: "karan-id.pdf",
      mimeType: "application/pdf",
      bytes: SAMPLE_PDF_BYTES,
      uploadedById: "user-staff",
    },
    create: {
      learnerId: "learner-no-llr",
      type: "ID_PROOF",
      fileName: "karan-id.pdf",
      mimeType: "application/pdf",
      bytes: SAMPLE_PDF_BYTES,
      uploadedById: "user-staff",
    },
  });
  await prisma.learner.update({
    where: { id: "learner-no-llr" },
    data: { documentsComplete: false },
  });
}

async function seedPracticeAttempts(): Promise<void> {
  const attempts = [
    // Aarav Mehta: last 2 attempts >= 12/15 -> Ready for LL test.
    {
      id: "practice-aarav-1",
      learnerId: "learner-aarav",
      score: 13,
      total: 15,
      passed: true,
      createdAt: daysAgo(3),
    },
    {
      id: "practice-aarav-2",
      learnerId: "learner-aarav",
      score: 14,
      total: 15,
      passed: true,
      createdAt: daysAgo(1),
    },
    // Riya Sharma: NOT ready (scores below 12/15).
    {
      id: "practice-riya-1",
      learnerId: "learner-llr-20",
      score: 7,
      total: 15,
      passed: false,
      createdAt: daysAgo(2),
    },
    {
      id: "practice-riya-2",
      learnerId: "learner-llr-20",
      score: 10,
      total: 15,
      passed: true,
      createdAt: daysAgo(1),
    },
  ];

  for (const attempt of attempts) {
    await prisma.practiceAttempt.upsert({
      where: { id: attempt.id },
      update: attempt,
      create: attempt,
    });
  }
}

async function seedInstructorLeaves(): Promise<void> {
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const tomorrowDateOnly = new Date(
    Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() + 1)
  );
  await prisma.instructorLeave.upsert({
    where: { id: "leave-rajesh-tomorrow" },
    update: {
      instructorId: "inst-rajesh",
      fromDate: tomorrowDateOnly,
      toDate: tomorrowDateOnly,
      reason: "Personal leave",
    },
    create: {
      id: "leave-rajesh-tomorrow",
      instructorId: "inst-rajesh",
      fromDate: tomorrowDateOnly,
      toDate: tomorrowDateOnly,
      reason: "Personal leave",
    },
  });
}

async function seedSchoolProfile(): Promise<void> {
  await prisma.schoolProfile.upsert({
    where: { id: "school-profile-default" },
    update: {
      name: "FirstGear Driving School",
      address: "Pune, Maharashtra",
      phone: "020 2567 8900",
      email: "owner@firstgear.local",
      gstin: "27ABCDE1234F1Z5",
      openTime: "06:00",
      closeTime: "20:00",
      slotStepMinutes: 15,
    },
    create: {
      id: "school-profile-default",
      name: "FirstGear Driving School",
      address: "Pune, Maharashtra",
      phone: "020 2567 8900",
      email: "owner@firstgear.local",
      gstin: "27ABCDE1234F1Z5",
      openTime: "06:00",
      closeTime: "20:00",
      slotStepMinutes: 15,
    },
  });
}

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  if (process.env.SEED_MODE === "minimal") {
    await seedSchoolProfile();
    await seedOwnerOnly(passwordHash);
    await seedCourses();
    process.stdout.write(
      [
        "Seeded minimal mode (school profile + owner account + 4 courses).",
        `  OWNER: 9820000001 / owner@firstgear.local (password: ${DEMO_PASSWORD})`,
        "",
      ].join("\n")
    );
    return;
  }

  await seedSchoolProfile();
  await seedCoreUsers(passwordHash);
  await seedCourses();
  await seedInstructors(passwordHash);
  await seedVehicles();
  await seedLearnersAndEnrollments(passwordHash);
  await seedLessonsAndNotes();
  const bulkCount = await seedBulkHistory();
  await seedEnquiries();
  await seedInvoicesAndPayments();
  await seedVehicleCosts();
  await seedLicenceTests();
  await seedShareLink();
  await seedDocumentsAndSignatures();
  await seedPracticeAttempts();
  await seedInstructorLeaves();

  const summary = [
    `Seeded ${bulkCount} historical lessons across past 60 days.`,
    "Demo lesson IDs:",
    "  Meera 07:00-07:45 IST tomorrow: lesson-meera-demo-0700",
    "  Late cancel (~2h from seed):    lesson-late-cancel-demo",
    "Demo credentials (password for all: Clutch@123):",
    "  OWNER:      9820000001 / owner@firstgear.local",
    "  STAFF:      9820000002 / staff@firstgear.local",
    "  INSTRUCTOR: 9820000101 / meera@firstgear.local (Meera Deshmukh)",
    "  LEARNER:    9820000201 / aarav@firstgear.local (Aarav Mehta)",
    "",
  ].join("\n");

  process.stdout.write(summary);
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
