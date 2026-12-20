import { formatSchoolToastPrefix } from "@/lib/format";

export function normalizeWhatsAppPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string | null {
  const normalizedPhone = normalizeWhatsAppPhone(phone);
  if (!normalizedPhone) return null;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}

export function buildInvoiceWhatsAppUrl(params: {
  phone: string;
  learnerName: string;
  invoiceNumber: string;
  grandTotal: string;
  paidTotal: string;
  balance: string;
  schoolName: string;
  schoolPhone: string;
}): string | null {
  const schoolName = params.schoolName.trim() || "FirstGear Driving School";
  const shortSchool = formatSchoolToastPrefix(schoolName);
  const message = `Hi ${params.learnerName}, your ${schoolName} bill ${params.invoiceNumber} is ₹${params.grandTotal}. Paid ₹${params.paidTotal}, balance ₹${params.balance}. – ${shortSchool}, ${params.schoolPhone}`;
  return buildWhatsAppUrl(params.phone, message);
}

export function buildLessonReminderWhatsAppUrl(params: {
  phone: string;
  learnerName: string;
  date: string;
  time: string;
  instructorName: string;
  vehicleName: string;
  pickupAddress?: string | null;
  schoolName?: string;
}): string | null {
  const shortSchool = formatSchoolToastPrefix(params.schoolName);
  const pickupPart = params.pickupAddress?.trim() ? ` Pickup: ${params.pickupAddress.trim()}.` : "";
  const message = `Hi ${params.learnerName}, reminder: your driving lesson is on ${params.date} at ${params.time} with ${params.instructorName}, ${params.vehicleName}.${pickupPart} Free cancellation up to 3 hours before. – ${shortSchool}`;
  return buildWhatsAppUrl(params.phone, message);
}

export function buildDebtorWhatsAppUrl(params: {
  phone: string;
  learnerName: string;
  balance: string;
  schoolName?: string;
  schoolPhone?: string;
}): string | null {
  const schoolName = params.schoolName?.trim() || "FirstGear Driving School";
  const shortSchool = formatSchoolToastPrefix(schoolName);
  const phoneSuffix = params.schoolPhone?.trim() ? `, ${params.schoolPhone.trim()}` : "";
  const message = `Hi ${params.learnerName}, gentle reminder from ${schoolName}: your pending balance is ₹${params.balance}. Please clear it when convenient. – ${shortSchool}${phoneSuffix}`;
  return buildWhatsAppUrl(params.phone, message);
}
