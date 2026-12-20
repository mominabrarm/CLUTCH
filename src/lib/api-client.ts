import { formatErrorMessage } from "@/lib/format-error";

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
export type EnquirySource = "CALL" | "WALK_IN" | "WHATSAPP" | "WEBSITE";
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

export type AuthSession = Pick<
  AuthUser,
  "id" | "name" | "role" | "mustChangePassword" | "learnerId" | "instructorId"
>;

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
  nickname: string | null;
  makeModel: string | null;
  vehicleName: string;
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
  workStart: string;
  workEnd: string;
  hourlyRate?: string;
  status: InstructorStatus;
  outsideHoursCount?: number;
};

export type InstructorPayItem = {
  instructorId: string;
  name: string;
  status: InstructorStatus;
  completedCount: number;
  noShowCount: number;
  taughtCount: number;
  hours: number;
  hourlyRate: string;
  pay: string;
};

export type InstructorPayPeriod = {
  label: string;
  start: string;
  end: string;
  items: InstructorPayItem[];
  totalHours: number;
  totalPay: string;
};

export type LearnerSummary = {
  id: string;
  name: string;
  phone: string;
  status: LearnerStatus;
  documentsComplete: boolean;
  isReady: boolean;
  readyForLlTest?: boolean;
  llrIssueDate: string | null;
  activeEnrollment?: {
    id: string;
    courseName: string;
    lessonsRemaining: number;
    lessonCount: number;
    lessonMinutes?: number;
    status: EnrollmentStatus;
  };
};

export type PracticeAttempt = {
  id: string;
  score: number;
  total: number;
  passed: boolean;
  createdAt: string;
};

export type PracticeQuestion = {
  id: string;
  question: string;
  options: [string, string, string, string];
};

export type GradedPracticeResult = {
  questionId: string;
  question: string;
  options: [string, string, string, string];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
};

export type SchoolSchedule = {
  openTime: string;
  closeTime: string;
  slotStepMinutes: number;
};

export type PublicSchoolProfile = {
  name: string;
  address: string;
  phone: string;
};

export type UserSummary = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: Role;
  isActive: boolean;
  createdAt: string;
};

export type SchoolProfile = SchoolSchedule & {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string | null;
  gstin: string | null;
};

export type OverlapSuggestion = {
  startsAt: string;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleRegistration: string;
  vehicleName: string;
  makeModel: string | null;
};

export type AvailabilityInstructor = {
  id: string;
  name: string;
  gender: "FEMALE" | "MALE" | "OTHER";
  workStart: string;
  workEnd: string;
};

export type AvailabilityVehicle = {
  id: string;
  registration: string;
  nickname: string | null;
  makeModel: string | null;
  vehicleName: string;
  type: "CAR" | "SCOOTER";
  isDualControl: boolean;
};

export type AvailabilityResponse = {
  instructors: AvailabilityInstructor[];
  vehicles: AvailabilityVehicle[];
  reason?: string;
  suggestions?: OverlapSuggestion[];
};

export type Slot = {
  startsAt: string;
  endsAt: string;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleRegistration: string;
  vehicleName: string;
  makeModel: string | null;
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
  vehicleName: string;
  makeModel: string | null;
  startsAt: string;
  endsAt: string;
  status: LessonStatus;
  isTrial: boolean;
  isExtra: boolean;
  chargeAmount: string;
  pickupAddress: string | null;
  remindedAt?: string | null;
  needsNewInstructor?: boolean;
  lessonNumber: number | null;
  lessonCount: number | null;
};

export type InstructorLeave = {
  id: string;
  instructorId: string;
  instructorName: string;
  fromDate: string;
  toDate: string;
  reason: string | null;
  createdAt: string;
};

export type LeaveAffectedLesson = {
  id: string;
  learnerId: string;
  learnerName: string;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleName: string;
  vehicleRegistration: string;
  makeModel: string | null;
  startsAt: string;
  endsAt: string;
  freeInstructors: Array<{ id: string; name: string; gender: "FEMALE" | "MALE" | "OTHER" }>;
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
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolGstin: string | null;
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
  interestedCourseName?: string | null;
  createdAt: string;
};

export type LicenceTest = {
  id: string;
  learnerId?: string;
  enrollmentId: string;
  vehicleId: string;
  vehicleRegistration?: string;
  vehicleName?: string;
  makeModel?: string | null;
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

export type DocumentType = "ID_PROOF" | "ADDRESS_PROOF" | "PHOTO";

export type LearnerDocument = {
  id: string;
  type: DocumentType;
  fileName: string;
  mimeType: string;
  createdAt: string;
  url: string;
};

export type DocumentChecklist = {
  idProof: boolean;
  addressProof: boolean;
  photo: boolean;
  signed: boolean;
  allComplete: boolean;
};

export type LearnerDetail = LearnerSummary & {
  address: string | null;
  pickupAddress: string | null;
  vehicleType: "CAR" | "SCOOTER";
  dateOfBirth: string | null;
  llrNumber: string | null;
  preferredCourseId: string | null;
  preferredCourseName: string | null;
  prefersWomanInstructor: boolean;
  documents?: LearnerDocument[];
  documentChecklist?: DocumentChecklist;
  practiceAttempts?: PracticeAttempt[];
  mostUsedVehicleId?: string | null;
  enrollments: Array<{
    id: string;
    courseName: string;
    lessonsRemaining: number;
    lessonCount: number;
    lessonMinutes?: number;
    status: EnrollmentStatus;
    testDate: string | null;
    signatureDataUrl?: string | null;
    signedAt?: string | null;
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
  vehicleName?: string;
  makeModel?: string | null;
  vehicleRegistration?: string;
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
    vehicleName: string;
    makeModel: string | null;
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

export type RescueLesson = {
  id: string;
  learnerId: string;
  learnerName: string;
  learnerPhone: string;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  vehicleName: string;
  vehicleRegistration: string;
  vehicleType: "CAR" | "SCOOTER";
  startsAt: string;
  endsAt: string;
  freeVehicles: Array<{
    id: string;
    registration: string;
    vehicleName: string;
    makeModel: string | null;
  }>;
};

export type RescueResult = {
  moved: Array<{
    lessonId: string;
    learnerName: string;
    startsAt: string;
    vehicleId: string;
    vehicleName: string;
  }>;
  failed: Array<{
    lessonId: string;
    learnerName: string;
    startsAt: string;
    reason: string;
  }>;
};

type RawLearnerEnrollment = {
  id: string;
  lessonsRemaining: number;
  status: EnrollmentStatus;
  courseName?: string;
  lessonCount?: number;
  lessonMinutes?: number;
  testDate?: string | null;
  course?: {
    name: string;
    lessonCount: number;
    lessonMinutes?: number;
  };
};

type RawLearnerLesson = Omit<Lesson, "learnerName" | "lessonNumber" | "lessonCount"> & {
  learnerName?: string;
  lessonNumber?: number | null;
  lessonCount?: number | null;
};

type RawLearnerDetail = Omit<LearnerDetail, "enrollments" | "lessons"> & {
  enrollments: RawLearnerEnrollment[];
  lessons: RawLearnerLesson[];
};

type MockResponse<T> = () => ApiResult<T>;

const mockProgressNotesByLesson = new Map<string, ProgressNote>();

function mapHttpStatusToErrorCode(status: number): ErrorCode {
  if (status === 401) return "UNAUTHENTICATED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "ILLEGAL_TRANSITION";
  return "VALIDATION_FAILED";
}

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
      const rawError = (await response.json()) as ApiError;
      return {
        error: {
          error: {
            ...rawError.error,
            message: formatErrorMessage(rawError),
          },
        },
      };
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
  return request<{ user: AuthUser }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function logout(): Promise<ApiResult<undefined>> {
  return request<undefined>("/api/auth/logout", { method: "POST" });
}

export async function signupLearner(input: {
  name: string;
  phone: string;
  email?: string;
  dateOfBirth: string;
  vehicleType: "CAR" | "SCOOTER";
  preferredCourseId: string;
  pickupAddress: string;
  password: string;
}): Promise<ApiResult<{ user: AuthUser; learnerId: string; message: string }>> {
  return request<{ user: AuthUser; learnerId: string; message: string }>("/api/signup", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getSignupCourses(): Promise<ApiResult<{ items: Course[] }>> {
  return request<{ items: Course[] }>("/api/signup");
}

export async function getAuthMe(): Promise<ApiResult<AuthSession>> {
  return request<AuthSession>("/api/auth/me");
}

export async function getSetupStatus(): Promise<ApiResult<{ needsSetup: boolean }>> {
  return request<{ needsSetup: boolean }>("/api/setup/status");
}

export async function setupSchool(input: {
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  gstin?: string;
  name: string;
  phone: string;
  email?: string;
  password: string;
}): Promise<ApiResult<{ user: AuthUser }>> {
  return request<{ user: AuthUser }>("/api/setup", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<ApiResult<undefined>> {
  return request<undefined>("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getCourses(): Promise<ApiResult<{ items: Course[] }>> {
  return request<{ items: Course[] }>("/api/courses");
}

export async function getVehicles(): Promise<ApiResult<{ items: Vehicle[] }>> {
  return request<{ items: Vehicle[] }>("/api/vehicles");
}

export async function getInstructors(): Promise<ApiResult<{ items: Instructor[] }>> {
  return request<{ items: Instructor[] }>("/api/instructors");
}

export async function getSchoolSchedule(): Promise<ApiResult<SchoolSchedule>> {
  return request<SchoolSchedule>("/api/school");
}

export async function getSchoolProfile(): Promise<ApiResult<SchoolProfile>> {
  return request<SchoolProfile>("/api/school");
}

export async function getPublicSchoolProfile(): Promise<ApiResult<PublicSchoolProfile>> {
  return request<PublicSchoolProfile>("/api/school/public");
}

export async function getUsers(): Promise<ApiResult<{ items: UserSummary[] }>> {
  return request<{ items: UserSummary[] }>("/api/users");
}

export async function updateSchoolProfile(input: {
  name?: string;
  address?: string;
  phone?: string;
  email?: string | null;
  gstin?: string | null;
  openTime?: string;
  closeTime?: string;
  slotStepMinutes?: 15 | 30 | 60;
}): Promise<ApiResult<SchoolProfile>> {
  return request<SchoolProfile>("/api/school", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function getSlots(input: {
  learnerId?: string;
  date: string;
}): Promise<ApiResult<{ items: Slot[] }>> {
  const params = new URLSearchParams({ date: input.date });
  if (input.learnerId) params.set("learnerId", input.learnerId);
  return request<{ items: Slot[] }>(`/api/slots?${params.toString()}`);
}

export async function getAvailability(input: {
  learnerId?: string;
  startsAt: string;
  durationMinutes?: number;
  femaleOnly?: boolean;
}): Promise<ApiResult<AvailabilityResponse>> {
  const params = new URLSearchParams({ startsAt: input.startsAt });
  if (input.learnerId) params.set("learnerId", input.learnerId);
  if (input.durationMinutes !== undefined) {
    params.set("durationMinutes", String(input.durationMinutes));
  }
  if (input.femaleOnly !== undefined) {
    params.set("femaleOnly", input.femaleOnly ? "true" : "false");
  }
  return request<AvailabilityResponse>(`/api/availability?${params.toString()}`);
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
  return request<{ items: Lesson[] }>(`/api/lessons${query ? `?${query}` : ""}`);
}

export async function bookLesson(input: {
  learnerId: string;
  instructorId: string;
  vehicleId: string;
  startsAt: string;
  durationMinutes?: number;
  pickupAddress?: string;
  isTrial?: boolean;
  allowAnyInstructorGender?: boolean;
}): Promise<ApiResult<Lesson>> {
  return request<Lesson>("/api/lessons", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function moveLesson(
  lessonId: string,
  input: {
    startsAt?: string;
    durationMinutes?: number;
    instructorId?: string;
    vehicleId?: string;
  }
): Promise<ApiResult<Lesson>> {
  return request<Lesson>(`/api/lessons/${lessonId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function cancelLesson(lessonId: string): Promise<ApiResult<Lesson>> {
  return request<Lesson>(`/api/lessons/${lessonId}/cancel`, { method: "POST" });
}

export async function completeLesson(lessonId: string): Promise<ApiResult<Lesson>> {
  return request<Lesson>(`/api/lessons/${lessonId}/complete`, { method: "POST" });
}

export async function markLessonNoShow(lessonId: string): Promise<ApiResult<Lesson>> {
  return request<Lesson>(`/api/lessons/${lessonId}/no-show`, { method: "POST" });
}

export async function getLearners(
  query = "",
  options?: { llReady?: boolean }
): Promise<ApiResult<{ items: LearnerSummary[] }>> {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (options?.llReady) params.set("llReady", "1");
  const path = params.toString() ? `/api/learners?${params.toString()}` : "/api/learners";
  return request<{ items: LearnerSummary[] }>(path);
}

function normalizeLearnerDetail(raw: RawLearnerDetail): LearnerDetail {
  const enrollments = raw.enrollments.map((enrollment) => ({
    id: enrollment.id,
    courseName: enrollment.courseName ?? enrollment.course?.name ?? "Course",
    lessonsRemaining: enrollment.lessonsRemaining,
    lessonCount: enrollment.lessonCount ?? enrollment.course?.lessonCount ?? 0,
    lessonMinutes: enrollment.lessonMinutes ?? enrollment.course?.lessonMinutes,
    status: enrollment.status,
    testDate: enrollment.testDate ?? null,
    signatureDataUrl: (enrollment as { signatureDataUrl?: string | null }).signatureDataUrl ?? null,
    signedAt: (enrollment as { signedAt?: string | null }).signedAt ?? null,
  }));

  const active = enrollments.find((item) => item.status !== "PASSED") ?? enrollments[0];

  const lessons: Lesson[] = raw.lessons.map((lesson) => ({
    ...lesson,
    learnerName: lesson.learnerName ?? raw.name,
    lessonNumber: lesson.lessonNumber ?? null,
    lessonCount: lesson.lessonCount ?? null,
  }));

  return {
    ...raw,
    activeEnrollment: raw.activeEnrollment ?? active,
    enrollments,
    lessons,
  };
}

export async function getLearner(learnerId: string): Promise<ApiResult<LearnerDetail>> {
  const result = await request<RawLearnerDetail>(`/api/learners/${learnerId}`);
  if ("error" in result) return result;
  return { data: normalizeLearnerDetail(result.data) };
}

export async function createProspect(input: {
  name: string;
  phone: string;
  address?: string;
  pickupAddress?: string;
  vehicleType: "CAR" | "SCOOTER";
  dateOfBirth?: string;
  llrNumber?: string;
  llrIssueDate?: string;
  prefersWomanInstructor: boolean;
}): Promise<ApiResult<LearnerDetail>> {
  const result = await request<RawLearnerDetail>("/api/learners", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if ("error" in result) return result;
  return {
    data: normalizeLearnerDetail({
      ...result.data,
      enrollments: result.data.enrollments ?? [],
      lessons: result.data.lessons ?? [],
      progressNotes: result.data.progressNotes ?? [],
      licenceTests: result.data.licenceTests ?? [],
      dues: result.data.dues ?? "0.00",
      isReady: result.data.isReady ?? false,
    }),
  };
}

export async function updateLearner(
  learnerId: string,
  input: {
    prefersWomanInstructor?: boolean;
    pickupAddress?: string | null;
    address?: string | null;
    dateOfBirth?: string;
    llrNumber?: string | null;
    llrIssueDate?: string | null;
  }
): Promise<ApiResult<LearnerDetail>> {
  const result = await request<RawLearnerDetail>(`/api/learners/${learnerId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  if ("error" in result) return result;
  return { data: normalizeLearnerDetail(result.data) };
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
    temporaryPassword: string | null;
  }>
> {
  return request(`/api/learners/${learnerId}/convert`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function uploadLearnerDocuments(
  learnerId: string,
  formData: FormData
): Promise<ApiResult<LearnerDetail>> {
  const result = await request<RawLearnerDetail>(`/api/learners/${learnerId}/documents`, {
    method: "POST",
    body: formData,
  });
  if ("error" in result) return result;
  return getLearner(learnerId);
}

export async function getPracticeQuestions(): Promise<
  ApiResult<{
    questions: PracticeQuestion[];
    total: number;
    passMark: number;
    readyMark: number;
  }>
> {
  return request("/api/practice-test/questions");
}

export async function getPracticeAttempts(learnerId?: string): Promise<
  ApiResult<{
    items: PracticeAttempt[];
    readyForLlTest: boolean;
    passMark: number;
    readyMark: number;
  }>
> {
  const query = learnerId ? `?learnerId=${encodeURIComponent(learnerId)}` : "";
  return request(`/api/practice-test/attempts${query}`);
}

export async function submitPracticeAttempt(
  answers: Array<{ questionId: string; selectedIndex: number }>
): Promise<
  ApiResult<{
    attempt: PracticeAttempt;
    results: GradedPracticeResult[];
    readyForLlTest: boolean;
  }>
> {
  return request("/api/practice-test/attempts", {
    method: "POST",
    body: JSON.stringify({ answers }),
  });
}

export async function signEnrollment(
  enrollmentId: string,
  input: { signatureDataUrl: string }
): Promise<
  ApiResult<{
    enrollmentId: string;
    learnerId: string;
    signatureDataUrl: string | null;
    signedAt: string | null;
    documentsComplete: boolean;
  }>
> {
  return request(`/api/enrollments/${enrollmentId}/sign`, {
    method: "POST",
    body: JSON.stringify(input),
  });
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
  return request(`/api/enrollments/${enrollmentId}/test`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function offerNextCourseEnquiry(
  learnerId: string
): Promise<ApiResult<{ enquiry: Enquiry; nextCourseName: string }>> {
  return request(`/api/learners/${learnerId}/offer-next-course`, { method: "POST" });
}

export async function recordLicenceTestResult(
  licenceTestId: string,
  input: { result: TestResult }
): Promise<
  ApiResult<{ enrollment: { id: string; status: EnrollmentStatus }; offerNextCourse: boolean }>
> {
  return request(`/api/licence-tests/${licenceTestId}/result`, {
    method: "POST",
    body: JSON.stringify(input),
  });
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
      if (mockProgressNotesByLesson.has(input.lessonId)) {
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
        lessonId: input.lessonId,
        skills: input.skills,
        rating: input.rating,
        comment: input.comment ?? null,
        createdAt: new Date().toISOString(),
      };
      mockProgressNotesByLesson.set(input.lessonId, note);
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
      const items = Array.from(mockProgressNotesByLesson.values());
      const latestThree = items.slice(0, 3);
      const isReady = latestThree.length === 3 && latestThree.every((note) => note.rating >= 4);
      return { data: { items, isReady } };
    }
  );
}

export async function getKpis(range: "today" | "week" | "month"): Promise<ApiResult<Kpis>> {
  return request<Kpis>(`/api/kpis?range=${range}`, undefined, () => ({
    data: {
      lessonsCount: 0,
      instructorHours: [],
      incomeByCourse: [],
      totalIncome: "0.00",
      duesTotal: "0.00",
      topDebtors: [],
      costPerVehicle: [],
      firstTryPassRate: null,
      enquiryConversion: null,
    },
  }));
}

export async function getAlerts(): Promise<ApiResult<{ items: Alert[] }>> {
  return request<{ items: Alert[] }>("/api/alerts", undefined, () => ({
    data: { items: [] },
  }));
}

export async function createUser(input: {
  name: string;
  phone: string;
  email?: string;
  role: "STAFF" | "INSTRUCTOR";
  password: string;
  gender?: "FEMALE" | "MALE" | "OTHER";
  workStart?: string;
  workEnd?: string;
}): Promise<ApiResult<AuthUser>> {
  return request<AuthUser>("/api/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function createCourse(input: Omit<Course, "id">): Promise<ApiResult<Course>> {
  return request<Course>("/api/courses", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateCourse(
  courseId: string,
  input: Partial<Omit<Course, "id">>
): Promise<ApiResult<Course>> {
  return request<Course>(`/api/courses/${courseId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function createVehicle(input: {
  registration: string;
  nickname: string;
  makeModel?: string;
  type: "CAR" | "SCOOTER";
  isDualControl: boolean;
  insuranceDueOn: string;
  serviceDueOn: string;
}): Promise<ApiResult<Vehicle>> {
  return request<Vehicle>("/api/vehicles", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateVehicle(
  vehicleId: string,
  input: {
    registration?: string;
    nickname?: string;
    makeModel?: string | null;
  }
): Promise<ApiResult<Vehicle>> {
  return request<Vehicle>(`/api/vehicles/${vehicleId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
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
  return request<Vehicle>(`/api/vehicles/${vehicleId}/status`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function reportVehicleBreakdown(
  vehicleId: string
): Promise<ApiResult<BreakdownResponse>> {
  const result = await request<BreakdownResponse | (Vehicle & { affectedLessons?: Lesson[] })>(
    `/api/vehicles/${vehicleId}/breakdown`,
    { method: "POST" }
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
  return request<{ items: VehicleCost[]; total: string }>(`/api/vehicles/${vehicleId}/costs`);
}

export async function getVehicleRescueLessons(
  vehicleId: string
): Promise<ApiResult<{ vehicle: Vehicle; items: RescueLesson[] }>> {
  return request(`/api/vehicles/${vehicleId}/rescue`);
}

export async function rescueVehicleLessons(
  vehicleId: string,
  input: { lessonId?: string; targetVehicleId?: string; moveAll?: boolean }
): Promise<ApiResult<RescueResult>> {
  return request(`/api/vehicles/${vehicleId}/rescue`, {
    method: "POST",
    body: JSON.stringify(input),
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
  return request(`/api/vehicles/${vehicleId}/costs`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function createInstructor(input: {
  name: string;
  phone: string;
  email?: string;
  password: string;
  gender: "FEMALE" | "MALE" | "OTHER";
  workStart: string;
  workEnd: string;
}): Promise<ApiResult<AuthUser>> {
  return createUser({ ...input, role: "INSTRUCTOR" });
}

export async function updateInstructor(
  instructorId: string,
  input: Partial<Pick<Instructor, "gender" | "workStart" | "workEnd" | "hourlyRate" | "status">>
): Promise<ApiResult<Instructor>> {
  return request<Instructor>(`/api/instructors/${instructorId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function getInstructorPay(): Promise<
  ApiResult<{ thisMonth: InstructorPayPeriod; lastMonth: InstructorPayPeriod }>
> {
  return request("/api/instructors/pay");
}

export async function getInstructorLeaves(): Promise<
  ApiResult<{ leaves: InstructorLeave[]; affectedLessons: LeaveAffectedLesson[] }>
> {
  return request("/api/instructors/leave");
}

export async function createInstructorLeave(
  instructorId: string,
  input: { fromDate: string; toDate: string; reason?: string }
): Promise<ApiResult<InstructorLeave>> {
  return request(`/api/instructors/${instructorId}/leave`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function deleteInstructorLeave(
  leaveId: string
): Promise<ApiResult<{ deleted: boolean }>> {
  return request(`/api/instructors/leave/${leaveId}`, { method: "DELETE" });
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
  return request<{ items: Invoice[] }>(`/api/invoices${query ? `?${query}` : ""}`);
}

export async function getInvoice(invoiceId: string): Promise<ApiResult<Invoice>> {
  return request<Invoice>(`/api/invoices/${invoiceId}`);
}

export async function createInvoice(input: {
  enrollmentId: string;
  govtFeeAmount?: string;
}): Promise<ApiResult<Invoice>> {
  return request<Invoice>("/api/invoices", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function issueInvoice(invoiceId: string): Promise<ApiResult<Invoice>> {
  return request<Invoice>(`/api/invoices/${invoiceId}/issue`, { method: "POST" });
}

export async function addInvoicePayment(
  invoiceId: string,
  input: { amount: string; method: PaymentMethod }
): Promise<ApiResult<Invoice>> {
  return request<Invoice>(`/api/invoices/${invoiceId}/payments`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function createEnquiry(input: {
  name: string;
  phone: string;
  source: EnquirySource;
  vehicleType: "CAR" | "SCOOTER";
  dateOfBirth?: string;
  llrNumber?: string;
  llrIssueDate?: string;
  pickupAddress?: string;
  prefersWomanInstructor: boolean;
}): Promise<ApiResult<{ enquiry: Enquiry; learnerId: string }>> {
  return request<{ enquiry: Enquiry; learnerId: string }>("/api/enquiries", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getEnquiries(
  status?: EnquiryStatus
): Promise<ApiResult<{ items: Enquiry[] }>> {
  const query = status ? `?status=${status}` : "";
  return request<{ items: Enquiry[] }>(`/api/enquiries${query}`);
}

export async function updateEnquiry(
  enquiryId: string,
  input: { status: "LOST"; lostReason: string }
): Promise<ApiResult<Enquiry>> {
  return request<Enquiry>(`/api/enquiries/${enquiryId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function createShareLink(
  learnerId: string
): Promise<ApiResult<{ token: string; url: string; expiresAt: string }>> {
  return request<{ token: string; url: string; expiresAt: string }>(
    `/api/learners/${learnerId}/share-links`,
    { method: "POST" }
  );
}

export async function getSharedProgress(token: string): Promise<ApiResult<PublicLearnerProgress>> {
  return request<PublicLearnerProgress>(`/api/share/${encodeURIComponent(token)}`);
}

export type TomorrowReminderItem = {
  id: string;
  learnerId: string;
  learnerName: string;
  learnerPhone: string;
  instructorName: string;
  vehicleName: string;
  vehicleRegistration: string;
  makeModel: string | null;
  startsAt: string;
  endsAt: string;
  pickupAddress: string | null;
  remindedAt: string | null;
};

export async function getTomorrowReminders(): Promise<
  ApiResult<{ date: string; items: TomorrowReminderItem[] }>
> {
  return request("/api/reminders/tomorrow");
}

export async function markLessonReminded(
  lessonId: string,
  reminded = true
): Promise<ApiResult<{ id: string; remindedAt: string | null }>> {
  return request(`/api/lessons/${lessonId}/remind`, {
    method: "POST",
    body: JSON.stringify({ reminded }),
  });
}

export type SharedOwnerReport = {
  schoolName: string;
  range: "today" | "week" | "month";
  generatedAt: string;
  expiresAt: string;
  summary: Omit<Kpis, "topDebtors">;
};

export async function createReportShareLink(
  range: "today" | "week" | "month"
): Promise<
  ApiResult<{ token: string; url: string; range: "today" | "week" | "month"; expiresAt: string }>
> {
  return request("/api/reports/share-links", {
    method: "POST",
    body: JSON.stringify({ range }),
  });
}

export async function getSharedReport(token: string): Promise<ApiResult<SharedOwnerReport>> {
  return request(`/api/reports/share/${encodeURIComponent(token)}`);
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
