import { z } from "zod";

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const DOCUMENT_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
const PHOTO_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

function isUploadedFile(value: unknown): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    "arrayBuffer" in value &&
    typeof value.arrayBuffer === "function" &&
    "size" in value &&
    typeof value.size === "number" &&
    "type" in value &&
    typeof value.type === "string"
  );
}

function buildFileSchema(allowedTypes: readonly string[], label: string) {
  return z
    .custom<File>(isUploadedFile, `${label} must be a valid file`)
    .refine((file) => file.size > 0, `${label} cannot be empty`)
    .refine((file) => file.size <= MAX_DOCUMENT_BYTES, `${label} must be at most 5 MB`)
    .refine((file) => allowedTypes.includes(file.type), `${label} has an unsupported file type`);
}

export const listLearnersQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
});

export const createLearnerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{10,20}$/, "Enter a valid phone number"),
  address: z.string().trim().max(300).optional(),
  pickupAddress: z.string().trim().max(300).optional(),
  vehicleType: z.enum(["CAR", "SCOOTER"]),
  llrIssueDate: z
    .string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid date")
    .optional(),
  prefersWomanInstructor: z.boolean().default(false),
});

export const convertLearnerSchema = z.object({
  courseId: z.string().trim().min(1, "Course is required"),
});

export const uploadDocumentsSchema = z
  .object({
    idProof: buildFileSchema(DOCUMENT_MIME_TYPES, "ID proof").optional(),
    addressProof: buildFileSchema(DOCUMENT_MIME_TYPES, "Address proof").optional(),
    photo: buildFileSchema(PHOTO_MIME_TYPES, "Photo").optional(),
  })
  .refine((data) => Boolean(data.idProof || data.addressProof || data.photo), {
    message: "Upload at least one document",
  });

export function extractDocumentFields(formData: FormData) {
  const idProof = formData.get("idProof");
  const addressProof = formData.get("addressProof");
  const photo = formData.get("photo");

  return {
    ...(idProof !== null ? { idProof } : {}),
    ...(addressProof !== null ? { addressProof } : {}),
    ...(photo !== null ? { photo } : {}),
  };
}

export type ListLearnersQuery = z.infer<typeof listLearnersQuerySchema>;
export type CreateLearnerInput = z.infer<typeof createLearnerSchema>;
export type ConvertLearnerInput = z.infer<typeof convertLearnerSchema>;
export type UploadDocumentsInput = z.infer<typeof uploadDocumentsSchema>;
