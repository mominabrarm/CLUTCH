"use client";

import type { FormEvent } from "react";
import type { Course, LearnerDetail, Vehicle } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PasswordInput } from "@/components/ui/password-input";
import { Select } from "@/components/ui/select";
import { formatErrorTitle } from "@/lib/format-error";
import {
  formatDateInputIST,
  formatDateIST,
  formatRupees,
  formatVehicleLabel,
} from "@/lib/format";
import { sanitizeLlrNumberInput } from "@/lib/validation";

type LearnerModalsProps = {
  learner: LearnerDetail;
  courses: Course[];
  vehicles: Vehicle[];
  eligibleForTest: LearnerDetail["enrollments"];
  llrEligibleFrom: Date | null;
  llrExpiresOn: Date | null;
  isSaving: boolean;
  uploading: boolean;
  isConvertOpen: boolean;
  selectedCourseId: string;
  convertedPassword: string | null;
  isDocumentsOpen: boolean;
  uploadError: string | null;
  isTestOpen: boolean;
  testEnrollmentId: string;
  testDate: string;
  testVehicleId: string;
  testError: { code: string; message: string } | null;
  shareUrl: string | null;
  isEditOpen: boolean;
  editPickup: string;
  editDob: string;
  editLlrNumber: string;
  editLlrIssueDate: string;
  editFieldErrors: {
    pickupAddress?: string;
    dateOfBirth?: string;
    llrNumber?: string;
    llrIssueDate?: string;
  };
  onCloseConvert: () => void;
  onCourseChange: (courseId: string) => void;
  onConvert: (event: FormEvent<HTMLFormElement>) => void;
  onCloseConvertedPassword: () => void;
  onCloseDocuments: () => void;
  onUploadDocuments: (event: FormEvent<HTMLFormElement>) => void;
  onCloseTest: () => void;
  onTestEnrollmentChange: (enrollmentId: string) => void;
  onTestDateChange: (date: string) => void;
  onTestVehicleChange: (vehicleId: string) => void;
  onBookTest: (event: FormEvent<HTMLFormElement>) => void;
  onBookOnEligibleDate: () => void;
  onCloseShare: () => void;
  onCopiedShare: () => void;
  onCloseEdit: () => void;
  onEditPickupChange: (value: string) => void;
  onEditDobChange: (value: string) => void;
  onEditLlrNumberChange: (value: string) => void;
  onEditLlrIssueDateChange: (value: string) => void;
  onSaveProfileDetails: (event: FormEvent<HTMLFormElement>) => void;
};

export function LearnerModals({
  learner,
  courses,
  vehicles,
  eligibleForTest,
  llrEligibleFrom,
  llrExpiresOn,
  isSaving,
  uploading,
  isConvertOpen,
  selectedCourseId,
  convertedPassword,
  isDocumentsOpen,
  uploadError,
  isTestOpen,
  testEnrollmentId,
  testDate,
  testVehicleId,
  testError,
  shareUrl,
  isEditOpen,
  editPickup,
  editDob,
  editLlrNumber,
  editLlrIssueDate,
  editFieldErrors,
  onCloseConvert,
  onCourseChange,
  onConvert,
  onCloseConvertedPassword,
  onCloseDocuments,
  onUploadDocuments,
  onCloseTest,
  onTestEnrollmentChange,
  onTestDateChange,
  onTestVehicleChange,
  onBookTest,
  onBookOnEligibleDate,
  onCloseShare,
  onCopiedShare,
  onCloseEdit,
  onEditPickupChange,
  onEditDobChange,
  onEditLlrNumberChange,
  onEditLlrIssueDateChange,
  onSaveProfileDetails,
}: LearnerModalsProps) {
  return (
    <>
      <Modal isOpen={isConvertOpen} onClose={onCloseConvert} title="Convert prospect">
        {courses.length ? (
          <form className="space-y-4" onSubmit={onConvert}>
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-2">
              <p className="text-xs font-medium text-[#111827] tabular-nums">
                Mobile: {learner.phone}
              </p>
              <p className="text-xs text-[#4B5563]">This number becomes the login</p>
            </div>
            <Select
              label="Course"
              onChange={(event) => onCourseChange(event.target.value)}
              placeholder="Choose a course"
              value={selectedCourseId}
            >
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name} · {formatRupees(course.price)}
                </option>
              ))}
            </Select>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button onClick={onCloseConvert} variant="secondary">
                Cancel
              </Button>
              <Button isLoading={isSaving} type="submit">
                Convert learner
              </Button>
            </div>
          </form>
        ) : (
          <EmptyState
            description="A course must be available before this prospect can be converted."
            title="No courses available"
          />
        )}
      </Modal>

      <Modal
        isOpen={Boolean(convertedPassword)}
        onClose={onCloseConvertedPassword}
        title="Learner converted"
      >
        {convertedPassword ? (
          <div className="space-y-4">
            <p className="text-sm text-[#4B5563]">
              Share this temporary password with {learner.name}. It is shown only once.
            </p>
            <PasswordInput
              className="bg-[#F8F9FB] font-mono font-semibold"
              label="Temporary password"
              readOnly
              value={convertedPassword}
            />
            <div className="flex justify-end">
              <Button onClick={onCloseConvertedPassword}>Done</Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        isOpen={isDocumentsOpen}
        onClose={onCloseDocuments}
        title="Upload learner documents"
      >
        <form className="space-y-4" onSubmit={onUploadDocuments}>
          <p className="text-xs text-[#4B5563]">
            Upload one or more files (JPG, PNG, or PDF, max 2 MB each). Originals are verified at
            the RTO.
          </p>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">ID proof</span>
            <input
              accept="image/jpeg,image/png,.pdf"
              className="block min-h-11 w-full rounded-lg border border-[#E5E7EB] bg-white p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
              name="idProof"
              type="file"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Address proof</span>
            <input
              accept="image/jpeg,image/png,.pdf"
              className="block min-h-11 w-full rounded-lg border border-[#E5E7EB] bg-white p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
              name="addressProof"
              type="file"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#111827]">Photo</span>
            <input
              accept="image/jpeg,image/png"
              className="block min-h-11 w-full rounded-lg border border-[#E5E7EB] bg-white p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
              name="photo"
              type="file"
            />
          </label>
          {uploadError ? <ErrorBanner message={uploadError} /> : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={onCloseDocuments} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={uploading} type="submit">
              Upload documents
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isTestOpen} onClose={onCloseTest} title="Book a licence test">
        <div className="mb-5 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] p-4">
          <p className="text-sm font-medium text-[#111111]">Eligibility summary</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[#4B5563]">
            <li>
              LLR issue date:{" "}
              <span className="font-medium text-[#111111]">
                {learner.llrIssueDate ? formatDateIST(learner.llrIssueDate) : "Not on file"}
              </span>
            </li>
            {llrEligibleFrom && llrExpiresOn ? (
              <li>
                Valid test window:{" "}
                <span className="font-medium text-[#111111]">
                  {formatDateIST(llrEligibleFrom)} to {formatDateIST(llrExpiresOn)}
                </span>
              </li>
            ) : null}
            <li>
              Outstanding dues:{" "}
              <span className="font-medium text-[#111111]">{formatRupees(learner.dues)}</span>
            </li>
          </ul>
        </div>
        <form className="space-y-4" onSubmit={onBookTest}>
          <Select
            label="Enrollment"
            onChange={(event) => onTestEnrollmentChange(event.target.value)}
            placeholder="Choose an eligible enrollment"
            value={testEnrollmentId}
          >
            {eligibleForTest.map((enrollment) => (
              <option key={enrollment.id} value={enrollment.id}>
                {enrollment.courseName}
              </option>
            ))}
          </Select>
          <Input
            label="Test date"
            min={formatDateInputIST(new Date())}
            onChange={(event) => onTestDateChange(event.target.value)}
            required
            type="date"
            value={testDate}
          />
          <div>
            <Select
              label="Vehicle"
              onChange={(event) => onTestVehicleChange(event.target.value)}
              value={testVehicleId}
            >
              <option value="">Use the most-used vehicle</option>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {formatVehicleLabel(vehicle.vehicleName, vehicle.makeModel)} (
                  {vehicle.registration})
                </option>
              ))}
            </Select>
            {learner.mostUsedVehicleId && testVehicleId === learner.mostUsedVehicleId ? (
              <p className="mt-1.5 text-xs font-medium text-emerald-700">
                {vehicles.find((v) => v.id === testVehicleId)?.type === "SCOOTER"
                  ? "Same scooter they practised in"
                  : "Same car they practised in"}
              </p>
            ) : null}
          </div>
          {testError ? (
            <div className="space-y-2">
              <ErrorBanner
                code={testError.code}
                message={testError.message}
                title={formatErrorTitle(testError.code)}
              />
              {testError.code === "LICENCE_NOT_ELIGIBLE" &&
              llrEligibleFrom &&
              (testEnrollmentId || eligibleForTest[0]?.id) ? (
                <Button
                  isLoading={isSaving}
                  onClick={onBookOnEligibleDate}
                  size="small"
                  type="button"
                  variant="secondary"
                >
                  Book on {formatDateIST(llrEligibleFrom)}
                </Button>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={onCloseTest} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              Book test
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(shareUrl)} onClose={onCloseShare} title="Share learner progress">
        {shareUrl ? (
          <div className="space-y-4">
            <p className="text-sm text-[#4B5563]">
              This read-only progress link expires in 30 days.
            </p>
            <a
              className="block break-all text-sm font-medium text-[#E45732] underline"
              href={shareUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              {shareUrl}
            </a>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                onClick={() => {
                  navigator.clipboard?.writeText(shareUrl);
                  onCopiedShare();
                }}
                variant="secondary"
              >
                Copy link
              </Button>
              <Button onClick={onCloseShare}>Done</Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal isOpen={isEditOpen} onClose={onCloseEdit} title="Edit learner details">
        <form className="space-y-4" noValidate onSubmit={onSaveProfileDetails}>
          <Input
            error={editFieldErrors.pickupAddress}
            label="Pickup address"
            onChange={(event) => onEditPickupChange(event.target.value)}
            placeholder="5–120 characters, e.g. Paud Road, Kothrud"
            required
            value={editPickup}
          />
          <Input
            error={editFieldErrors.dateOfBirth}
            label="Date of birth"
            onChange={(event) => onEditDobChange(event.target.value)}
            type="date"
            value={editDob}
          />
          <Input
            error={editFieldErrors.llrNumber}
            label="LLR number"
            maxLength={20}
            onChange={(event) => onEditLlrNumberChange(sanitizeLlrNumberInput(event.target.value))}
            placeholder="e.g. MH12/2026/001234"
            value={editLlrNumber}
          />
          <Input
            error={editFieldErrors.llrIssueDate}
            label="LLR issue date"
            onChange={(event) => onEditLlrIssueDateChange(event.target.value)}
            type="date"
            value={editLlrIssueDate}
          />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={onCloseEdit} variant="secondary">
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              Save details
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
