export type ErrorCode =
  | "VALIDATION_FAILED"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "LESSON_OVERLAP"
  | "ILLEGAL_TRANSITION"
  | "NO_LLR_ON_FILE"
  | "LICENCE_NOT_ELIGIBLE"
  | "LICENCE_EXPIRED"
  | "BALANCE_DUE";

export type ApiError = {
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
};

export type ApiResult<T> = { data: T } | { error: ApiError };

export type Role = "OWNER" | "STAFF" | "INSTRUCTOR" | "LEARNER";
export type LearnerStatus = "PROSPECT" | "ACTIVE";
export type EnrollmentStatus = "ACTIVE" | "COURSE_DONE" | "TEST_BOOKED" | "PASSED" | "FAILED";
export type LessonStatus =
  "SCHEDULED" | "COMPLETED" | "CANCELLED_FREE" | "CANCELLED_LATE" | "NO_SHOW";
export type VehicleStatus = "AVAILABLE" | "IN_SERVICE" | "BREAKDOWN";
export type InstructorStatus = "ACTIVE" | "ON_LEAVE";
export type EnquirySource = "CALL" | "WALK_IN" | "WHATSAPP";
export type EnquiryStatus = "NEW" | "TRIAL_BOOKED" | "CONVERTED" | "LOST";
export type InvoiceStatus = "DRAFT" | "ISSUED" | "PART_PAID" | "PAID";
export type InvoiceLineType =
  "COURSE_FEE" | "EXTRA_LESSON" | "REFRESHER" | "LICENCE_SERVICE" | "GOVT_FEE";
export type PaymentMethod = "CASH" | "CARD" | "UPI";
export type VehicleCostType = "FUEL" | "SERVICE" | "INSURANCE" | "REPAIR" | "FINE";
export type TestResult = "PASSED" | "FAILED";

export type AuthUser = {
  id: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  learnerId?: string;
  instructorId?: string;
};

export type AuthSession = Pick<AuthUser, "id" | "name" | "role" | "learnerId" | "instructorId">;

export type Course = {
  id: string;
  name: string;
  vehicleType: "CAR" | "SCOOTER";
  price: string;
  lessonCount: number;
  lessonMinutes: number;
  extraLessonPrice: string;
  includesLicenceService: boolean;
};

export type Vehicle = {
  id: string;
  registration: string;
  type: "CAR" | "SCOOTER";
  isDualControl: boolean;
  insuranceDueOn: string;
  serviceDueOn: string;
  status: VehicleStatus;
  hasOpenAlert: boolean;
  breakdownCount: number;
};

export type Instructor = {
  id: string;
  name: string;
  gender: "FEMALE" | "MALE" | "OTHER";
  shift: "MORNING" | "EVENING";
  status: InstructorStatus;
};

export type LearnerSummary = {
  id: string;
  name: string;
  phone: string;
  status: LearnerStatus;
  documentsComplete: boolean;
  isReady: boolean;
  llrIssueDate: string | null;
  activeEnrollment?: {
    id: string;
    courseName: string;
    lessonsRemaining: number;
    lessonCount: number;
    status: EnrollmentStatus;
  };
};

export type Slot = {
  startsAt: string;
  endsAt: string;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleRegistration: string;
};

export type Lesson = {
  id: string;
  learnerId: string;
  learnerName: string;
  enrollmentId: string | null;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleRegistration: string;
  startsAt: string;
  endsAt: string;
  status: LessonStatus;
  isTrial: boolean;
  isExtra: boolean;
  chargeAmount: string;
  pickupAddress: string | null;
  lessonNumber: number;
  lessonCount: number;
};

export type InvoiceLine = {
  lineType: InvoiceLineType;
  description: string;
  quantity: number;
  unitPrice: string;
  isTaxable: boolean;
  gstRate: string;
  gstAmount: string;
  lineTotal: string;
};

export type Invoice = {
  id: string;
  number: string;
  learnerId: string;
  learnerName: string;
  courseName: string;
  status: InvoiceStatus;
  taxableSubtotal: string;
  gstTotal: string;
  govtFeeTotal: string;
  grandTotal: string;
  paidTotal: string;
  balance: string;
  issuedAt: string | null;
  lines: InvoiceLine[];
  payments: Array<{ amount: string; method: PaymentMethod; paidAt: string }>;
};

export type Enquiry = {
  id: string;
  learnerId: string;
  name: string;
  phone: string;
  source: EnquirySource;
  status: EnquiryStatus;
  lostReason: string | null;
  createdAt: string;
};

export type LicenceTest = {
  id: string;
  learnerId: string;
  enrollmentId: string;
  vehicleId: string;
  testDate: string;
  attemptNumber: number;
  result: TestResult | null;
};

export type VehicleCost = {
  id: string;
  vehicleId: string;
  type: VehicleCostType;
  amount: string;
  occurredAt: string;
  note: string | null;
  tracedLessonId: string | null;
};

export type PublicLearnerProgress = {
  learnerName: string;
  courseName: string;
  lessonsDone: number;
  lessonCount: number;
  isReady: boolean;
  notes: Array<{
    date: string;
    skills: string[];
    rating: number;
    comment: string | null;
  }>;
};

export type ProgressNote = {
  id: string;
  lessonId: string;
  skills: string[];
  rating: number;
  comment: string | null;
  createdAt: string;
};

export type LearnerDetail = LearnerSummary & {
  address: string | null;
  pickupAddress: string | null;
  vehicleType: "CAR" | "SCOOTER";
  prefersWomanInstructor: boolean;
  enrollments: Array<{
    id: string;
    courseName: string;
    lessonsRemaining: number;
    lessonCount: number;
    status: EnrollmentStatus;
    testDate: string | null;
  }>;
  lessons: Lesson[];
  progressNotes: ProgressNote[];
  dues: string;
  licenceTests: LicenceTest[];
};

export type Alert = {
  type: "BREAKDOWN" | "LLR_EXPIRING" | "INSURANCE_DUE" | "SERVICE_DUE";
  message: string;
  refId: string;
};

export type Kpis = {
  lessonsCount: number;
  instructorHours: Array<{
    instructorId: string;
    name: string;
    hours: number;
  }>;
  incomeByCourse: Array<{ courseName: string; amount: string }>;
  totalIncome: string;
  duesTotal: string;
  topDebtors: Array<{ learnerId: string; name: string; balance: string }>;
  costPerVehicle: Array<{
    vehicleId: string;
    registration: string;
    cost: string;
    breakdowns: number;
  }>;
  firstTryPassRate: number | null;
  enquiryConversion: number | null;
};

export type BreakdownResponse = {
  vehicle: Vehicle;
  affectedLessons: Lesson[];
};

type MockResponse<T> = () => ApiResult<T>;

function mapHttpStatusToErrorCode(status: number): ErrorCode {
  if (status === 401) return "UNAUTHENTICATED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "ILLEGAL_TRANSITION";
  return "VALIDATION_FAILED";
}

function getIstDate(daysFromToday = 0): string {
  const date = new Date(Date.now() + 330 * 60_000);
  date.setUTCDate(date.getUTCDate() + daysFromToday);
  return date.toISOString().slice(0, 10);
}

function getIstDateTime(date: string, hour: number, minute: number): string {
  const hourText = String(hour).padStart(2, "0");
  const minuteText = String(minute).padStart(2, "0");
  return new Date(`${date}T${hourText}:${minuteText}:00+05:30`).toISOString();
}

function toCents(amount: string): number {
  const parsed = Number.parseFloat(amount);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

function createMockLesson(date: string, id: string, hour: number): Lesson {
  const startsAt = getIstDateTime(date, hour, 0);
  return {
    id,
    learnerId: "learner-ananya",
    learnerName: "Ananya Deshmukh",
    enrollmentId: "enrollment-ananya",
    instructorId: "instructor-meera",
    instructorName: "Meera Kulkarni",
    vehicleId: "vehicle-1",
    vehicleRegistration: "MH-12-FG-101 (Car 1)",
    startsAt,
    endsAt: new Date(new Date(startsAt).getTime() + 45 * 60_000).toISOString(),
    status: "SCHEDULED",
    isTrial: false,
    isExtra: false,
    chargeAmount: "0.00",
    pickupAddress: "FC Road, Pune",
    lessonNumber: 12,
    lessonCount: 20,
  };
}

let mockLearnerSequence = 1;
const mockCourses: Course[] = [
  {
    id: "course-car-20",
    name: "Car Basic (20 Lessons)",
    vehicleType: "CAR",
    price: "8500.00",
    lessonCount: 20,
    lessonMinutes: 45,
    extraLessonPrice: "450.00",
    includesLicenceService: true,
  },
  {
    id: "course-scooter-10",
    name: "Scooter Standard (10 Lessons)",
    vehicleType: "SCOOTER",
    price: "3500.00",
    lessonCount: 10,
    lessonMinutes: 30,
    extraLessonPrice: "450.00",
    includesLicenceService: false,
  },
  {
    id: "course-refresher",
    name: "Car Refresher (1 Lesson)",
    vehicleType: "CAR",
    price: "700.00",
    lessonCount: 1,
    lessonMinutes: 60,
    extraLessonPrice: "700.00",
    includesLicenceService: false,
  },
];

const mockLearners: LearnerDetail[] = [
  {
    id: "learner-ananya",
    name: "Ananya Deshmukh",
    phone: "9822011122",
    status: "ACTIVE",
    documentsComplete: true,
    isReady: true,
    llrIssueDate: new Date(Date.now() - 40 * 24 * 60 * 60_000).toISOString(),
    address: "Shivajinagar, Pune",
    pickupAddress: "FC Road, Pune",
    vehicleType: "CAR",
    prefersWomanInstructor: true,
    activeEnrollment: {
      id: "enrollment-ananya",
      courseName: "Car Basic (20 Lessons)",
      lessonsRemaining: 8,
      lessonCount: 20,
      status: "ACTIVE",
    },
    enrollments: [
      {
        id: "enrollment-ananya",
        courseName: "Car Basic (20 Lessons)",
        lessonsRemaining: 8,
        lessonCount: 20,
        status: "ACTIVE",
        testDate: null,
      },
    ],
    lessons: [],
    progressNotes: [
      {
        id: "note-1",
        lessonId: "lesson-prev-1",
        skills: ["Clutch", "Brake", "Hill start"],
        rating: 4,
        comment: "Smooth hill start without rollback.",
        createdAt: new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString(),
      },
    ],
    dues: "0.00",
    licenceTests: [],
  },
  {
    id: "learner-rohan",
    name: "Rohan Joshi",
    phone: "9822033344",
    status: "PROSPECT",
    documentsComplete: false,
    isReady: false,
    llrIssueDate: null,
    address: null,
    pickupAddress: "Kothrud, Pune",
    vehicleType: "CAR",
    prefersWomanInstructor: false,
    enrollments: [],
    lessons: [],
    progressNotes: [],
    dues: "0.00",
    licenceTests: [],
  },
];

let mockLessons: Lesson[] = [];
function getMockLessons(): Lesson[] {
  if (!mockLessons.length) {
    mockLessons.push(
      createMockLesson(getIstDate(0), "lesson-today", 7),
      createMockLesson(getIstDate(1), "lesson-tomorrow", 8)
    );
  }
  return mockLessons;
}

const mockUsers: AuthUser[] = [];
const mockVehicles: Vehicle[] = [
  {
    id: "vehicle-1",
    registration: "MH-12-FG-101 (Car 1)",
    type: "CAR",
    isDualControl: true,
    insuranceDueOn: "2027-06-15T18:30:00.000Z",
    serviceDueOn: "2027-01-28T18:30:00.000Z",
    status: "AVAILABLE",
    hasOpenAlert: false,
    breakdownCount: 0,
  },
  {
    id: "vehicle-7",
    registration: "MH-12-FG-107 (Car 7)",
    type: "CAR",
    isDualControl: true,
    insuranceDueOn: "2026-12-31T18:30:00.000Z",
    serviceDueOn: "2026-12-28T18:30:00.000Z",
    status: "BREAKDOWN",
    hasOpenAlert: true,
    breakdownCount: 1,
  },
];

const mockInstructors: Instructor[] = [
  {
    id: "instructor-meera",
    name: "Meera Kulkarni",
    gender: "FEMALE",
    shift: "MORNING",
    status: "ACTIVE",
  },
  {
    id: "instructor-vikram",
    name: "Vikram Patil",
    gender: "MALE",
    shift: "EVENING",
    status: "ON_LEAVE",
  },
];

const mockEnquiries: Enquiry[] = [
  {
    id: "enquiry-1",
    learnerId: "learner-rohan",
    name: "Rohan Joshi",
    phone: "9822033344",
    source: "CALL",
    status: "NEW",
    lostReason: null,
    createdAt: new Date(Date.now() - 4 * 60 * 60_000).toISOString(),
  },
];

const mockInvoices: Invoice[] = [
  {
    id: "invoice-1",
    number: "FG-2026-0001",
    learnerId: "learner-ananya",
    learnerName: "Ananya Deshmukh",
    courseName: "Car Basic (20 Lessons)",
    status: "PART_PAID",
    taxableSubtotal: "8500.00",
    gstTotal: "1530.00",
    govtFeeTotal: "500.00",
    grandTotal: "10530.00",
    paidTotal: "6000.00",
    balance: "4530.00",
    issuedAt: new Date(Date.now() - 5 * 24 * 60 * 60_000).toISOString(),
    lines: [
      {
        lineType: "COURSE_FEE",
        description: "Car Basic (20 Lessons)",
        quantity: 1,
        unitPrice: "8500.00",
        isTaxable: true,
        gstRate: "18.00",
        gstAmount: "1530.00",
        lineTotal: "10030.00",
      },
      {
        lineType: "GOVT_FEE",
        description: "RTO Government Licence Fee",
        quantity: 1,
        unitPrice: "500.00",
        isTaxable: false,
        gstRate: "0.00",
        gstAmount: "0.00",
        lineTotal: "500.00",
      },
    ],
    payments: [
      {
        amount: "6000.00",
        method: "UPI",
        paidAt: new Date(Date.now() - 5 * 24 * 60 * 60_000).toISOString(),
      },
    ],
  },
];

const mockVehicleCosts: VehicleCost[] = [
  {
    id: "cost-1",
    vehicleId: "vehicle-1",
    type: "FUEL",
    amount: "2200.00",
    occurredAt: new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString(),
    note: "Full tank petrol",
    tracedLessonId: null,
  },
];

async function request<T>(
  path: string,
  options?: RequestInit,
  mockResponse?: MockResponse<T>
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      ...options,
      headers: {
        ...(options?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...options?.headers,
      },
    });

    if (response.ok) {
      if (response.status === 204) {
        return { data: undefined as T };
      }

      return { data: (await response.json()) as T };
    }

    const isJson = response.headers.get("content-type")?.includes("application/json") ?? false;
    if (response.status === 404 && !isJson && mockResponse) {
      return mockResponse();
    }

    if (isJson) {
      return { error: (await response.json()) as ApiError };
    }

    return {
      error: {
        error: {
          code: mapHttpStatusToErrorCode(response.status),
          message: "The request could not be completed.",
        },
      },
    };
  } catch {
    return {
      error: {
        error: {
          code: "VALIDATION_FAILED",
          message: "Unable to connect to Clutch.",
        },
      },
    };
  }
}

export async function login(input: {
  identifier: string;
  password: string;
}): Promise<ApiResult<{ user: AuthUser }>> {
  return request<{ user: AuthUser }>(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    () => {
      if (!input.identifier.trim() || !input.password) {
        return {
          error: {
            error: {
              code: "VALIDATION_FAILED",
              message: "Enter your phone or email and password.",
            },
          },
        };
      }

      const user: AuthUser = {
        id: "mock-owner",
        name: "FirstGear Owner",
        role: "OWNER",
        mustChangePassword: false,
      };
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("clutch-ui-session", JSON.stringify(user));
      }
      return { data: { user } };
    }
  );
}

export async function logout(): Promise<ApiResult<undefined>> {
  return request("/api/auth/logout", { method: "POST" }, () => {
    if (typeof window !== "undefined") window.sessionStorage.removeItem("clutch-ui-session");
    return { data: undefined };
  });
}

export async function getAuthMe(): Promise<ApiResult<AuthSession>> {
  return request<AuthSession>("/api/auth/me", undefined, () => {
    if (typeof window !== "undefined") {
      const session = window.sessionStorage.getItem("clutch-ui-session");
      if (session) {
        try {
          return { data: JSON.parse(session) as AuthSession };
        } catch {
          window.sessionStorage.removeItem("clutch-ui-session");
        }
      }
    }
    return {
      error: {
        error: {
          code: "UNAUTHENTICATED",
          message: "Authentication required.",
        },
      },
    };
  });
}

export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<ApiResult<undefined>> {
  return request<undefined>(
    "/api/auth/change-password",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    () => ({ data: undefined })
  );
}

export async function getCourses(): Promise<ApiResult<{ items: Course[] }>> {
  return request("/api/courses", undefined, () => ({ data: { items: mockCourses } }));
}

export async function getVehicles(): Promise<ApiResult<{ items: Vehicle[] }>> {
  return request("/api/vehicles", undefined, () => ({ data: { items: mockVehicles } }));
}

export async function getInstructors(): Promise<ApiResult<{ items: Instructor[] }>> {
  return request("/api/instructors", undefined, () => ({ data: { items: mockInstructors } }));
}

export async function getSlots(input: {
  learnerId?: string;
  date: string;
}): Promise<ApiResult<{ items: Slot[] }>> {
  const params = new URLSearchParams({ date: input.date });
  if (input.learnerId) params.set("learnerId", input.learnerId);
  return request(`/api/slots?${params.toString()}`, undefined, () => {
    const startOne = getIstDateTime(input.date, 7, 0);
    const startTwo = getIstDateTime(input.date, 9, 0);
    return {
      data: {
        items: [
          {
            startsAt: startOne,
            endsAt: new Date(new Date(startOne).getTime() + 45 * 60_000).toISOString(),
            instructorId: "instructor-meera",
            instructorName: "Meera Kulkarni",
            vehicleId: "vehicle-1",
            vehicleRegistration: "MH-12-FG-101 (Car 1)",
          },
          {
            startsAt: startTwo,
            endsAt: new Date(new Date(startTwo).getTime() + 45 * 60_000).toISOString(),
            instructorId: "instructor-meera",
            instructorName: "Meera Kulkarni",
            vehicleId: "vehicle-1",
            vehicleRegistration: "MH-12-FG-101 (Car 1)",
          },
        ],
      },
    };
  });
}

export async function getLessons(input: {
  from?: string;
  to?: string;
  learnerId?: string;
  instructorId?: string;
}): Promise<ApiResult<{ items: Lesson[] }>> {
  const params = new URLSearchParams();
  if (input.from) params.set("from", input.from);
  if (input.to) params.set("to", input.to);
  if (input.learnerId) params.set("learnerId", input.learnerId);
  if (input.instructorId) params.set("instructorId", input.instructorId);
  const query = params.toString();
  return request(`/api/lessons${query ? `?${query}` : ""}`, undefined, () => {
    const items = getMockLessons().filter((lesson) => {
      if (input.learnerId && input.learnerId !== lesson.learnerId) return false;
      if (input.instructorId && input.instructorId !== lesson.instructorId) return false;
      if (input.from && lesson.startsAt < input.from) return false;
      if (input.to && lesson.startsAt >= input.to) return false;
      return true;
    });
    return { data: { items } };
  });
}

export async function bookLesson(input: {
  learnerId: string;
  instructorId: string;
  vehicleId: string;
  startsAt: string;
  pickupAddress?: string;
  isTrial?: boolean;
}): Promise<ApiResult<Lesson>> {
  return request<Lesson>(
    "/api/lessons",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    () => {
      const learner = mockLearners.find((item) => item.id === input.learnerId);
      const instructor = mockInstructors.find((item) => item.id === input.instructorId);
      const vehicle = mockVehicles.find((item) => item.id === input.vehicleId);
      const startsAtMs = new Date(input.startsAt).getTime();
      const endsAtMs = startsAtMs + 45 * 60_000;
      const clashing = getMockLessons().find((existing) => {
        if (
          existing.status !== "SCHEDULED" &&
          existing.status !== "COMPLETED" &&
          existing.status !== "NO_SHOW"
        ) {
          return false;
        }
        const exStart = new Date(existing.startsAt).getTime();
        const exEnd = new Date(existing.endsAt).getTime();
        const overlaps = startsAtMs < exEnd && endsAtMs > exStart;
        if (!overlaps) return false;
        return (
          existing.instructorId === input.instructorId ||
          existing.vehicleId === input.vehicleId ||
          existing.learnerId === input.learnerId
        );
      });
      if (clashing) {
        let resource: "instructor" | "vehicle" | "learner" = "instructor";
        if (clashing.vehicleId === input.vehicleId) resource = "vehicle";
        else if (clashing.learnerId === input.learnerId) resource = "learner";
        return {
          error: {
            error: {
              code: "LESSON_OVERLAP",
              message: "Lesson overlaps with an existing booking.",
              details: {
                resource,
                clashingLessonId: clashing.id,
                startsAt: clashing.startsAt,
                endsAt: clashing.endsAt,
              },
            },
          },
        };
      }

      const lesson: Lesson = {
        id: `lesson-mock-${Date.now()}`,
        learnerId: input.learnerId,
        learnerName: learner?.name ?? "Learner",
        enrollmentId: input.isTrial ? null : (learner?.activeEnrollment?.id ?? null),
        instructorId: input.instructorId,
        instructorName: instructor?.name ?? "Meera Kulkarni",
        vehicleId: input.vehicleId,
        vehicleRegistration: vehicle?.registration ?? "Car 1",
        startsAt: input.startsAt,
        endsAt: new Date(endsAtMs).toISOString(),
        status: "SCHEDULED",
        isTrial: input.isTrial ?? false,
        isExtra: false,
        chargeAmount: "0.00",
        pickupAddress: input.pickupAddress ?? learner?.pickupAddress ?? null,
        lessonNumber: input.isTrial ? 1 : 13,
        lessonCount: input.isTrial ? 1 : (learner?.activeEnrollment?.lessonCount ?? 20),
      };
      getMockLessons().unshift(lesson);
      return { data: lesson };
    }
  );
}

export async function moveLesson(
  lessonId: string,
  input: { startsAt?: string; instructorId?: string; vehicleId?: string }
): Promise<ApiResult<Lesson>> {
  return request<Lesson>(
    `/api/lessons/${lessonId}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    () => {
      const lesson = getMockLessons().find((item) => item.id === lessonId);
      if (!lesson) {
        return { error: { error: { code: "NOT_FOUND", message: "Lesson not found." } } };
      }
      const hoursUntilStart = (new Date(lesson.startsAt).getTime() - Date.now()) / 3_600_000;
      if (hoursUntilStart < 3) {
        return {
          error: {
            error: {
              code: "ILLEGAL_TRANSITION",
              message: "Lessons cannot be moved less than 3 hours before start. Cancel instead.",
            },
          },
        };
      }
      if (input.startsAt) {
        lesson.startsAt = input.startsAt;
        lesson.endsAt = new Date(new Date(input.startsAt).getTime() + 45 * 60_000).toISOString();
      }
      if (input.instructorId) lesson.instructorId = input.instructorId;
      if (input.vehicleId) {
        lesson.vehicleId = input.vehicleId;
        lesson.vehicleRegistration =
          mockVehicles.find((vehicle) => vehicle.id === input.vehicleId)?.registration ??
          lesson.vehicleRegistration;
      }
      return { data: lesson };
    }
  );
}

export async function cancelLesson(lessonId: string): Promise<ApiResult<Lesson>> {
  return request<Lesson>(`/api/lessons/${lessonId}/cancel`, { method: "POST" }, () => {
    const lesson = getMockLessons().find((item) => item.id === lessonId);
    if (!lesson) return { error: { error: { code: "NOT_FOUND", message: "Lesson not found." } } };
    if (lesson.status !== "SCHEDULED") {
      return {
        error: {
          error: {
            code: "ILLEGAL_TRANSITION",
            message: "Only scheduled lessons can be cancelled.",
          },
        },
      };
    }
    const hoursUntilStart = (new Date(lesson.startsAt).getTime() - Date.now()) / 3_600_000;
    lesson.status = hoursUntilStart >= 3 ? "CANCELLED_FREE" : "CANCELLED_LATE";
    return { data: lesson };
  });
}

export async function completeLesson(lessonId: string): Promise<ApiResult<Lesson>> {
  return request<Lesson>(`/api/lessons/${lessonId}/complete`, { method: "POST" }, () => {
    const lesson = getMockLessons().find((item) => item.id === lessonId);
    if (!lesson) return { error: { error: { code: "NOT_FOUND", message: "Lesson not found." } } };
    lesson.status = "COMPLETED";
    return { data: lesson };
  });
}

export async function markLessonNoShow(lessonId: string): Promise<ApiResult<Lesson>> {
  return request<Lesson>(`/api/lessons/${lessonId}/no-show`, { method: "POST" }, () => {
    const lesson = getMockLessons().find((item) => item.id === lessonId);
    if (!lesson) return { error: { error: { code: "NOT_FOUND", message: "Lesson not found." } } };
    lesson.status = "NO_SHOW";
    return { data: lesson };
  });
}

export async function getLearners(query = ""): Promise<ApiResult<{ items: LearnerSummary[] }>> {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  const path = params.toString() ? `/api/learners?${params.toString()}` : "/api/learners";
  return request(path, undefined, () => ({
    data: {
      items: mockLearners.filter((learner) =>
        `${learner.name} ${learner.phone}`.toLowerCase().includes(query.trim().toLowerCase())
      ),
    },
  }));
}

export async function getLearner(learnerId: string): Promise<ApiResult<LearnerDetail>> {
  return request<LearnerDetail>(`/api/learners/${learnerId}`, undefined, () => {
    const learner = mockLearners.find((item) => item.id === learnerId);
    if (!learner) {
      return { error: { error: { code: "NOT_FOUND", message: "Learner not found." } } };
    }
    const openDues = mockInvoices
      .filter((inv) => inv.learnerId === learnerId)
      .reduce((sum, inv) => sum + toCents(inv.balance), 0);
    return {
      data: {
        ...learner,
        dues: fromCents(openDues),
        lessons: getMockLessons().filter((lesson) => lesson.learnerId === learnerId),
      },
    };
  });
}

export async function createProspect(input: {
  name: string;
  phone: string;
  address?: string;
  pickupAddress?: string;
  vehicleType: "CAR" | "SCOOTER";
  llrIssueDate?: string;
  prefersWomanInstructor: boolean;
}): Promise<ApiResult<LearnerDetail>> {
  return request<LearnerDetail>(
    "/api/learners",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    () => {
      const learner: LearnerDetail = {
        id: `learner-mock-${mockLearnerSequence++}`,
        ...input,
        status: "PROSPECT",
        documentsComplete: false,
        isReady: false,
        llrIssueDate: input.llrIssueDate ?? null,
        address: input.address ?? null,
        pickupAddress: input.pickupAddress ?? null,
        enrollments: [],
        lessons: [],
        progressNotes: [],
        dues: "0.00",
        licenceTests: [],
      };
      mockLearners.unshift(learner);
      return { data: learner };
    }
  );
}

export async function convertLearner(
  learnerId: string,
  input: { courseId: string }
): Promise<
  ApiResult<{
    enrollment: {
      id: string;
      learnerId: string;
      courseId: string;
      lessonsRemaining: number;
      status: EnrollmentStatus;
    };
    temporaryPassword: string;
  }>
> {
  return request(
    `/api/learners/${learnerId}/convert`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    () => {
      const learner = mockLearners.find((item) => item.id === learnerId);
      const course = mockCourses.find((item) => item.id === input.courseId) ?? mockCourses[0];
      const enrollmentId = `enrollment-${Date.now()}`;
      if (learner && course) {
        learner.status = "ACTIVE";
        learner.activeEnrollment = {
          id: enrollmentId,
          courseName: course.name,
          lessonsRemaining: course.lessonCount,
          lessonCount: course.lessonCount,
          status: "ACTIVE",
        };
        learner.enrollments.unshift({
          id: enrollmentId,
          courseName: course.name,
          lessonsRemaining: course.lessonCount,
          lessonCount: course.lessonCount,
          status: "ACTIVE",
          testDate: null,
        });
      }
      return {
        data: {
          enrollment: {
            id: enrollmentId,
            learnerId,
            courseId: input.courseId,
            lessonsRemaining: course?.lessonCount ?? 20,
            status: "ACTIVE",
          },
          temporaryPassword: "FG-" + Math.random().toString(36).slice(2, 8).toUpperCase(),
        },
      };
    }
  );
}

export async function uploadLearnerDocuments(
  learnerId: string,
  formData: FormData
): Promise<ApiResult<LearnerDetail>> {
  return request<LearnerDetail>(
    `/api/learners/${learnerId}/documents`,
    {
      method: "POST",
      body: formData,
    },
    () => {
      const learner = mockLearners.find((item) => item.id === learnerId);
      if (!learner) {
        return { error: { error: { code: "NOT_FOUND", message: "Learner not found." } } };
      }
      learner.documentsComplete = true;
      return { data: learner };
    }
  );
}

export async function bookLicenceTest(
  enrollmentId: string,
  input: { testDate: string; vehicleId?: string }
): Promise<
  ApiResult<{
    licenceTest: { id: string; testDate: string; vehicleId: string; attemptNumber: number };
    enrollment: {
      id: string;
      learnerId: string;
      courseId: string;
      lessonsRemaining: number;
      status: EnrollmentStatus;
    };
  }>
> {
  return request<{
    licenceTest: { id: string; testDate: string; vehicleId: string; attemptNumber: number };
    enrollment: {
      id: string;
      learnerId: string;
      courseId: string;
      lessonsRemaining: number;
      status: EnrollmentStatus;
    };
  }>(
    `/api/enrollments/${enrollmentId}/test`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    () => {
      const learner = mockLearners.find((item) =>
        item.enrollments.some((enr) => enr.id === enrollmentId)
      );
      if (!learner) {
        return { error: { error: { code: "NOT_FOUND", message: "Enrollment not found." } } };
      }
      if (!learner.llrIssueDate) {
        return {
          error: {
            error: {
              code: "NO_LLR_ON_FILE",
              message: "No learner's licence is on file for this learner.",
            },
          },
        };
      }
      const llrMs = new Date(learner.llrIssueDate).getTime();
      const testMs = new Date(input.testDate).getTime();
      const daysDiff = (testMs - llrMs) / (24 * 60 * 60_000);
      if (daysDiff < 30) {
        return {
          error: {
            error: {
              code: "LICENCE_NOT_ELIGIBLE",
              message: "Test date must be at least 30 days after the learner's licence issue date.",
            },
          },
        };
      }
      const sixMonthsLater = new Date(llrMs);
      sixMonthsLater.setUTCMonth(sixMonthsLater.getUTCMonth() + 6);
      if (testMs > sixMonthsLater.getTime()) {
        return {
          error: {
            error: {
              code: "LICENCE_EXPIRED",
              message: "Learner's licence expires 6 months after issue.",
            },
          },
        };
      }
      const openDues = mockInvoices
        .filter((inv) => inv.learnerId === learner.id)
        .reduce((sum, inv) => sum + toCents(inv.balance), 0);
      if (openDues > 0) {
        return {
          error: {
            error: {
              code: "BALANCE_DUE",
              message: "Clear all outstanding invoice balances before booking a licence test.",
            },
          },
        };
      }
      const enrollment = learner.enrollments.find((enr) => enr.id === enrollmentId);
      const vehicleId = input.vehicleId ?? mockVehicles[0]?.id ?? "vehicle-1";
      const test: LicenceTest = {
        id: `test-${Date.now()}`,
        learnerId: learner.id,
        enrollmentId,
        vehicleId,
        testDate: input.testDate,
        attemptNumber: learner.licenceTests.length + 1,
        result: null,
      };
      learner.licenceTests.unshift(test);
      if (enrollment) {
        enrollment.status = "TEST_BOOKED";
        enrollment.testDate = input.testDate;
      }
      return {
        data: {
          licenceTest: {
            id: test.id,
            testDate: test.testDate,
            vehicleId: test.vehicleId,
            attemptNumber: test.attemptNumber,
          },
          enrollment: {
            id: enrollmentId,
            learnerId: learner.id,
            courseId: "course-car-20",
            lessonsRemaining: enrollment?.lessonsRemaining ?? 0,
            status: "TEST_BOOKED",
          },
        },
      };
    }
  );
}

export async function recordLicenceTestResult(
  licenceTestId: string,
  input: { result: TestResult }
): Promise<
  ApiResult<{ enrollment: { id: string; status: EnrollmentStatus }; offerNextCourse: boolean }>
> {
  return request<{
    enrollment: { id: string; status: EnrollmentStatus };
    offerNextCourse: boolean;
  }>(
    `/api/licence-tests/${licenceTestId}/result`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    () => {
      for (const learner of mockLearners) {
        const test = learner.licenceTests.find((item) => item.id === licenceTestId);
        if (test) {
          test.result = input.result;
          const enrollment = learner.enrollments.find((enr) => enr.id === test.enrollmentId);
          if (enrollment) enrollment.status = input.result;
          if (learner.activeEnrollment?.id === test.enrollmentId) {
            learner.activeEnrollment.status = input.result;
          }
          return {
            data: {
              enrollment: {
                id: test.enrollmentId,
                status: input.result,
              },
              offerNextCourse: input.result === "PASSED",
            },
          };
        }
      }
      return { error: { error: { code: "NOT_FOUND", message: "Licence test not found." } } };
    }
  );
}

export async function createProgressNote(input: {
  lessonId: string;
  skills: string[];
  rating: number;
  comment?: string;
}): Promise<ApiResult<ProgressNote>> {
  return request<ProgressNote>(
    "/api/progress-notes",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    () => {
      const lesson = getMockLessons().find((item) => item.id === input.lessonId);
      if (!lesson) {
        return { error: { error: { code: "NOT_FOUND", message: "Lesson not found." } } };
      }
      const learner = mockLearners.find((item) => item.id === lesson.learnerId);
      if (!learner) {
        return { error: { error: { code: "NOT_FOUND", message: "Learner not found." } } };
      }
      if (learner.progressNotes.some((note) => note.lessonId === lesson.id)) {
        return {
          error: {
            error: {
              code: "ILLEGAL_TRANSITION",
              message: "A progress note already exists for this lesson.",
            },
          },
        };
      }
      const note: ProgressNote = {
        id: `progress-note-${Date.now()}`,
        lessonId: lesson.id,
        skills: input.skills,
        rating: input.rating,
        comment: input.comment ?? null,
        createdAt: new Date().toISOString(),
      };
      learner.progressNotes.unshift(note);
      const latestRatings = learner.progressNotes.slice(0, 3);
      learner.isReady =
        latestRatings.length === 3 &&
        latestRatings.every((progressNote) => progressNote.rating >= 4);
      return { data: note };
    }
  );
}

export async function getProgressNotes(
  learnerId: string
): Promise<ApiResult<{ items: ProgressNote[]; isReady: boolean }>> {
  return request<{ items: ProgressNote[]; isReady: boolean }>(
    `/api/progress-notes?learnerId=${encodeURIComponent(learnerId)}`,
    undefined,
    () => {
      const learner = mockLearners.find((item) => item.id === learnerId);
      if (!learner) {
        return { error: { error: { code: "NOT_FOUND", message: "Learner not found." } } };
      }
      return { data: { items: learner.progressNotes, isReady: learner.isReady } };
    }
  );
}

export async function getKpis(range: "today" | "week" | "month"): Promise<ApiResult<Kpis>> {
  return request(`/api/kpis?range=${range}`, undefined, () => ({
    data: {
      lessonsCount: range === "today" ? 8 : range === "week" ? 42 : 164,
      instructorHours: [
        { instructorId: "instructor-meera", name: "Meera Kulkarni", hours: 28.5 },
        { instructorId: "instructor-vikram", name: "Vikram Patil", hours: 21.0 },
      ],
      incomeByCourse: [
        { courseName: "Car Basic (20 Lessons)", amount: "68000.00" },
        { courseName: "Scooter Standard (10 Lessons)", amount: "14000.00" },
      ],
      totalIncome: "82000.00",
      duesTotal: "4530.00",
      topDebtors: [{ learnerId: "learner-ananya", name: "Ananya Deshmukh", balance: "4530.00" }],
      costPerVehicle: [
        {
          vehicleId: "vehicle-1",
          registration: "MH-12-FG-101 (Car 1)",
          cost: "2200.00",
          breakdowns: 0,
        },
        {
          vehicleId: "vehicle-7",
          registration: "MH-12-FG-107 (Car 7)",
          cost: "4800.00",
          breakdowns: 1,
        },
      ],
      firstTryPassRate: 0.78,
      enquiryConversion: 0.62,
    },
  }));
}

export async function getAlerts(): Promise<ApiResult<{ items: Alert[] }>> {
  return request("/api/alerts", undefined, () => ({
    data: {
      items: [
        {
          type: "BREAKDOWN",
          message: "Car 7 (MH-12-FG-107) reported a breakdown and needs inspection.",
          refId: "vehicle-7",
        },
      ],
    },
  }));
}

export async function createUser(input: {
  name: string;
  phone: string;
  email?: string;
  role: "STAFF" | "INSTRUCTOR";
  password: string;
  gender?: "FEMALE" | "MALE" | "OTHER";
  shift?: "MORNING" | "EVENING";
}): Promise<ApiResult<AuthUser>> {
  return request("/api/users", { method: "POST", body: JSON.stringify(input) }, () => {
    const user: AuthUser = {
      id: `user-mock-${Date.now()}`,
      name: input.name,
      role: input.role,
      mustChangePassword: true,
    };
    if (input.role === "INSTRUCTOR" && input.gender && input.shift) {
      const instructor: Instructor = {
        id: `instructor-mock-${Date.now()}`,
        name: input.name,
        gender: input.gender,
        shift: input.shift,
        status: "ACTIVE",
      };
      mockInstructors.push(instructor);
      user.instructorId = instructor.id;
    }
    mockUsers.push(user);
    return { data: user };
  });
}

export async function createCourse(input: Omit<Course, "id">): Promise<ApiResult<Course>> {
  return request("/api/courses", { method: "POST", body: JSON.stringify(input) }, () => {
    const course: Course = { id: `course-mock-${Date.now()}`, ...input };
    mockCourses.push(course);
    return { data: course };
  });
}

export async function updateCourse(
  courseId: string,
  input: Partial<Omit<Course, "id">>
): Promise<ApiResult<Course>> {
  return request<Course>(
    `/api/courses/${courseId}`,
    { method: "PATCH", body: JSON.stringify(input) },
    () => {
      const course = mockCourses.find((item) => item.id === courseId);
      if (!course) return { error: { error: { code: "NOT_FOUND", message: "Course not found." } } };
      Object.assign(course, input);
      return { data: course };
    }
  );
}

export async function createVehicle(
  input: Pick<
    Vehicle,
    "registration" | "type" | "isDualControl" | "insuranceDueOn" | "serviceDueOn"
  >
): Promise<ApiResult<Vehicle>> {
  return request("/api/vehicles", { method: "POST", body: JSON.stringify(input) }, () => {
    const vehicle: Vehicle = {
      id: `vehicle-mock-${Date.now()}`,
      ...input,
      status: "AVAILABLE",
      hasOpenAlert: false,
      breakdownCount: 0,
    };
    mockVehicles.push(vehicle);
    return { data: vehicle };
  });
}

export async function updateVehicle(
  vehicleId: string,
  input: Partial<
    Pick<
      Vehicle,
      "registration" | "type" | "isDualControl" | "insuranceDueOn" | "serviceDueOn" | "status"
    >
  >
): Promise<ApiResult<Vehicle>> {
  return request<Vehicle>(
    `/api/vehicles/${vehicleId}`,
    { method: "PATCH", body: JSON.stringify(input) },
    () => {
      const vehicle = mockVehicles.find((item) => item.id === vehicleId);
      if (!vehicle) {
        return { error: { error: { code: "NOT_FOUND", message: "Vehicle not found." } } };
      }
      Object.assign(vehicle, input);
      return { data: vehicle };
    }
  );
}

export function getAllowedVehicleStatusTargets(status: VehicleStatus): VehicleStatus[] {
  if (status === "AVAILABLE") return ["IN_SERVICE"];
  if (status === "IN_SERVICE") return ["AVAILABLE"];
  return ["IN_SERVICE"];
}

export async function updateVehicleStatus(
  vehicleId: string,
  input: { status: VehicleStatus }
): Promise<ApiResult<Vehicle>> {
  return request<Vehicle>(
    `/api/vehicles/${vehicleId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    () => {
      const vehicle = mockVehicles.find((item) => item.id === vehicleId);
      if (!vehicle) {
        return { error: { error: { code: "NOT_FOUND", message: "Vehicle not found." } } };
      }
      if (vehicle.status === "BREAKDOWN" && input.status === "AVAILABLE") {
        return {
          error: {
            error: {
              code: "ILLEGAL_TRANSITION",
              message: "Vehicles in breakdown must go to IN SERVICE before becoming AVAILABLE.",
            },
          },
        };
      }
      if (vehicle.status !== "BREAKDOWN" && input.status === "BREAKDOWN") {
        vehicle.breakdownCount += 1;
        vehicle.hasOpenAlert = true;
      }
      if (input.status === "AVAILABLE") {
        vehicle.hasOpenAlert = false;
      }
      vehicle.status = input.status;
      return { data: vehicle };
    }
  );
}

export async function reportVehicleBreakdown(
  vehicleId: string
): Promise<ApiResult<BreakdownResponse>> {
  const result = await request<BreakdownResponse | (Vehicle & { affectedLessons?: Lesson[] })>(
    `/api/vehicles/${vehicleId}/breakdown`,
    { method: "POST" },
    () => {
      const vehicle = mockVehicles.find((item) => item.id === vehicleId);
      if (!vehicle) {
        return { error: { error: { code: "NOT_FOUND", message: "Vehicle not found." } } };
      }
      if (vehicle.status !== "BREAKDOWN") vehicle.breakdownCount += 1;
      vehicle.status = "BREAKDOWN";
      vehicle.hasOpenAlert = true;
      const affectedLessons = getMockLessons().filter(
        (lesson) =>
          lesson.vehicleId === vehicleId &&
          lesson.status === "SCHEDULED" &&
          lesson.startsAt > new Date().toISOString()
      );
      return { data: { vehicle, affectedLessons } };
    }
  );

  if ("error" in result) return result;
  if ("vehicle" in result.data) {
    return { data: result.data };
  }
  const { affectedLessons = [], ...vehicle } = result.data;
  return { data: { vehicle, affectedLessons } };
}

export async function getVehicleCosts(
  vehicleId: string
): Promise<ApiResult<{ items: VehicleCost[]; total: string }>> {
  return request(`/api/vehicles/${vehicleId}/costs`, undefined, () => {
    const items = mockVehicleCosts.filter((cost) => cost.vehicleId === vehicleId);
    const total = fromCents(items.reduce((sum, cost) => sum + toCents(cost.amount), 0));
    return { data: { items, total } };
  });
}

export async function createVehicleCost(
  vehicleId: string,
  input: { type: VehicleCostType; amount: string; occurredAt: string; note?: string }
): Promise<
  ApiResult<
    VehicleCost & {
      traced?: { lessonId: string; instructorName: string; learnerName: string } | null;
    }
  >
> {
  return request(
    `/api/vehicles/${vehicleId}/costs`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    () => {
      let traced: { lessonId: string; instructorName: string; learnerName: string } | null = null;
      if (input.type === "FINE") {
        const occurredMs = new Date(input.occurredAt).getTime();
        const match = getMockLessons().find((lesson) => {
          if (lesson.vehicleId !== vehicleId) return false;
          const start = new Date(lesson.startsAt).getTime();
          const end = new Date(lesson.endsAt).getTime();
          return occurredMs >= start && occurredMs < end;
        });
        if (match) {
          traced = {
            lessonId: match.id,
            instructorName: match.instructorName,
            learnerName: match.learnerName,
          };
        }
      }
      const cost: VehicleCost = {
        id: `cost-mock-${Date.now()}`,
        vehicleId,
        type: input.type,
        amount: fromCents(toCents(input.amount)),
        occurredAt: input.occurredAt,
        note: input.note ?? null,
        tracedLessonId: traced?.lessonId ?? null,
      };
      mockVehicleCosts.unshift(cost);
      return { data: { ...cost, traced } };
    }
  );
}

export async function createInstructor(input: {
  name: string;
  phone: string;
  email?: string;
  password: string;
  gender: "FEMALE" | "MALE" | "OTHER";
  shift: "MORNING" | "EVENING";
}): Promise<ApiResult<AuthUser>> {
  return createUser({ ...input, role: "INSTRUCTOR" });
}

export async function updateInstructor(
  instructorId: string,
  input: Partial<Pick<Instructor, "name" | "gender" | "shift" | "status">>
): Promise<ApiResult<Instructor>> {
  return request<Instructor>(
    `/api/instructors/${instructorId}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    () => {
      const instructor = mockInstructors.find((item) => item.id === instructorId);
      if (!instructor) {
        return { error: { error: { code: "NOT_FOUND", message: "Instructor not found." } } };
      }
      Object.assign(instructor, input);
      return { data: instructor };
    }
  );
}

export async function getInvoices(
  input: {
    learnerId?: string;
    status?: InvoiceStatus;
  } = {}
): Promise<ApiResult<{ items: Invoice[] }>> {
  const params = new URLSearchParams();
  if (input.learnerId) params.set("learnerId", input.learnerId);
  if (input.status) params.set("status", input.status);
  const query = params.toString();
  return request(`/api/invoices${query ? `?${query}` : ""}`, undefined, () => ({
    data: {
      items: mockInvoices.filter((invoice) => {
        if (input.learnerId && invoice.learnerId !== input.learnerId) return false;
        if (input.status && invoice.status !== input.status) return false;
        return true;
      }),
    },
  }));
}

export async function getInvoice(invoiceId: string): Promise<ApiResult<Invoice>> {
  return request<Invoice>(`/api/invoices/${invoiceId}`, undefined, () => {
    const invoice = mockInvoices.find((item) => item.id === invoiceId);
    if (!invoice) {
      return { error: { error: { code: "NOT_FOUND", message: "Invoice not found." } } };
    }
    return { data: invoice };
  });
}

export async function createInvoice(input: {
  enrollmentId: string;
  govtFeeAmount?: string;
}): Promise<ApiResult<Invoice>> {
  return request("/api/invoices", { method: "POST", body: JSON.stringify(input) }, () => {
    const learner = mockLearners.find((item) =>
      item.enrollments.some((enr) => enr.id === input.enrollmentId)
    );
    const enrollment = learner?.enrollments.find((enr) => enr.id === input.enrollmentId);
    const course = mockCourses.find((c) => c.name === enrollment?.courseName) ?? mockCourses[0];
    const baseCents = toCents(course?.price ?? "8500.00");
    const gstCents = Math.round(baseCents * 0.18);
    const govtCents = input.govtFeeAmount ? toCents(input.govtFeeAmount) : 0;
    const grandCents = baseCents + gstCents + govtCents;
    const lines: InvoiceLine[] = [
      {
        lineType: "COURSE_FEE",
        description: course?.name ?? "Course fee",
        quantity: 1,
        unitPrice: fromCents(baseCents),
        isTaxable: true,
        gstRate: "18.00",
        gstAmount: fromCents(gstCents),
        lineTotal: fromCents(baseCents + gstCents),
      },
    ];
    if (govtCents > 0) {
      lines.push({
        lineType: "GOVT_FEE",
        description: "RTO Government Licence Fee",
        quantity: 1,
        unitPrice: fromCents(govtCents),
        isTaxable: false,
        gstRate: "0.00",
        gstAmount: "0.00",
        lineTotal: fromCents(govtCents),
      });
    }
    const invoice: Invoice = {
      id: `invoice-mock-${Date.now()}`,
      number: `FG-2026-${String(mockInvoices.length + 1).padStart(4, "0")}`,
      learnerId: learner?.id ?? "learner-ananya",
      learnerName: learner?.name ?? "Learner",
      courseName: course?.name ?? "Course",
      status: "DRAFT",
      taxableSubtotal: fromCents(baseCents),
      gstTotal: fromCents(gstCents),
      govtFeeTotal: fromCents(govtCents),
      grandTotal: fromCents(grandCents),
      paidTotal: "0.00",
      balance: fromCents(grandCents),
      issuedAt: null,
      lines,
      payments: [],
    };
    mockInvoices.unshift(invoice);
    return { data: invoice };
  });
}

export async function issueInvoice(invoiceId: string): Promise<ApiResult<Invoice>> {
  return request<Invoice>(`/api/invoices/${invoiceId}/issue`, { method: "POST" }, () => {
    const invoice = mockInvoices.find((item) => item.id === invoiceId);
    if (!invoice) {
      return { error: { error: { code: "NOT_FOUND", message: "Invoice not found." } } };
    }
    if (invoice.status !== "DRAFT") {
      return {
        error: {
          error: {
            code: "ILLEGAL_TRANSITION",
            message: "Only draft invoices can be issued.",
          },
        },
      };
    }
    invoice.status = "ISSUED";
    invoice.issuedAt = new Date().toISOString();
    return { data: invoice };
  });
}

export async function addInvoicePayment(
  invoiceId: string,
  input: { amount: string; method: PaymentMethod }
): Promise<ApiResult<Invoice>> {
  return request<Invoice>(
    `/api/invoices/${invoiceId}/payments`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    () => {
      const invoice = mockInvoices.find((item) => item.id === invoiceId);
      if (!invoice) {
        return { error: { error: { code: "NOT_FOUND", message: "Invoice not found." } } };
      }
      if (invoice.status !== "ISSUED" && invoice.status !== "PART_PAID") {
        return {
          error: {
            error: {
              code: "VALIDATION_FAILED",
              message: "Payments can only be recorded on issued invoices.",
            },
          },
        };
      }
      const payCents = toCents(input.amount);
      const balanceCents = toCents(invoice.balance);
      if (payCents <= 0 || payCents > balanceCents) {
        return {
          error: {
            error: {
              code: "VALIDATION_FAILED",
              message: "Payment amount must be greater than 0 and not exceed the balance.",
            },
          },
        };
      }
      const paidCents = toCents(invoice.paidTotal) + payCents;
      const newBalanceCents = toCents(invoice.grandTotal) - paidCents;
      invoice.paidTotal = fromCents(paidCents);
      invoice.balance = fromCents(newBalanceCents);
      invoice.status = newBalanceCents === 0 ? "PAID" : "PART_PAID";
      invoice.payments.push({
        amount: fromCents(payCents),
        method: input.method,
        paidAt: new Date().toISOString(),
      });
      return { data: invoice };
    }
  );
}

export async function createEnquiry(input: {
  name: string;
  phone: string;
  source: EnquirySource;
  vehicleType: "CAR" | "SCOOTER";
  llrIssueDate?: string;
  pickupAddress?: string;
  prefersWomanInstructor: boolean;
}): Promise<ApiResult<{ enquiry: Enquiry; learnerId: string }>> {
  return request("/api/enquiries", { method: "POST", body: JSON.stringify(input) }, () => {
    const learnerId = `learner-mock-${mockLearnerSequence++}`;
    const learner: LearnerDetail = {
      id: learnerId,
      name: input.name,
      phone: input.phone,
      status: "PROSPECT",
      documentsComplete: false,
      isReady: false,
      llrIssueDate: input.llrIssueDate ?? null,
      address: null,
      pickupAddress: input.pickupAddress ?? null,
      vehicleType: input.vehicleType,
      prefersWomanInstructor: input.prefersWomanInstructor,
      enrollments: [],
      lessons: [],
      progressNotes: [],
      dues: "0.00",
      licenceTests: [],
    };
    const enquiry: Enquiry = {
      id: `enquiry-mock-${Date.now()}`,
      learnerId,
      name: input.name,
      phone: input.phone,
      source: input.source,
      status: "NEW",
      lostReason: null,
      createdAt: new Date().toISOString(),
    };
    mockLearners.unshift(learner);
    mockEnquiries.unshift(enquiry);
    return { data: { enquiry, learnerId } };
  });
}

export async function getEnquiries(
  status?: EnquiryStatus
): Promise<ApiResult<{ items: Enquiry[] }>> {
  const query = status ? `?status=${status}` : "";
  return request(`/api/enquiries${query}`, undefined, () => ({
    data: {
      items: status ? mockEnquiries.filter((enquiry) => enquiry.status === status) : mockEnquiries,
    },
  }));
}

export async function updateEnquiry(
  enquiryId: string,
  input: { status: "LOST"; lostReason: string }
): Promise<ApiResult<Enquiry>> {
  return request<Enquiry>(
    `/api/enquiries/${enquiryId}`,
    { method: "PATCH", body: JSON.stringify(input) },
    () => {
      const enquiry = mockEnquiries.find((item) => item.id === enquiryId);
      if (!enquiry) {
        return { error: { error: { code: "NOT_FOUND", message: "Enquiry not found." } } };
      }
      enquiry.status = input.status;
      enquiry.lostReason = input.lostReason;
      return { data: enquiry };
    }
  );
}

export async function createShareLink(
  learnerId: string
): Promise<ApiResult<{ token: string; url: string; expiresAt: string }>> {
  return request(`/api/learners/${learnerId}/share-links`, { method: "POST" }, () => ({
    data: {
      token: `mock-${learnerId}`,
      url: `/share/mock-${learnerId}`,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString(),
    },
  }));
}

export async function getSharedProgress(token: string): Promise<ApiResult<PublicLearnerProgress>> {
  return request<PublicLearnerProgress>(
    `/api/share/${encodeURIComponent(token)}`,
    undefined,
    () => {
      const learnerId = token.startsWith("mock-") ? token.slice(5) : "";
      const learner = mockLearners.find((item) => item.id === learnerId);
      if (!learner) {
        return {
          error: { error: { code: "NOT_FOUND", message: "Share link not found or expired." } },
        };
      }
      const enrollment = learner.enrollments[0];
      return {
        data: {
          learnerName: learner.name,
          courseName: enrollment?.courseName ?? "",
          lessonsDone: enrollment ? enrollment.lessonCount - enrollment.lessonsRemaining : 0,
          lessonCount: enrollment?.lessonCount ?? 0,
          isReady: learner.isReady,
          notes: learner.progressNotes.map((note) => ({
            date: note.createdAt,
            skills: note.skills,
            rating: note.rating,
            comment: note.comment,
          })),
        },
      };
    }
  );
}

export async function exportKpis(range: "today" | "week" | "month"): Promise<ApiResult<string>> {
  try {
    const response = await fetch(`/api/kpis/export?range=${range}`);
    if (response.ok) return { data: await response.text() };
    if (response.headers.get("content-type")?.includes("application/json")) {
      return { error: (await response.json()) as ApiError };
    }
    return {
      error: {
        error: {
          code: mapHttpStatusToErrorCode(response.status),
          message: "Unable to export KPI data.",
        },
      },
    };
  } catch {
    return {
      error: {
        error: {
          code: "VALIDATION_FAILED",
          message: "Unable to export KPI data.",
        },
      },
    };
  }
}
