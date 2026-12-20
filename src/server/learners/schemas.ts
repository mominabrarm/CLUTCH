import { z } from "zod";
import {
  getDateOfBirthError,
  llrNumberSchema,
  mobilePhoneSchema,
  optionalDateOfBirthSchema,
  optionalLlrIssueDateSchema,
} from "@/lib/validation";

const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;
const DOCUMENT_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
const PHOTO_MIME_TYPES = ["image/jpeg", "image/png"] as const;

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
  const allowedLabel = allowedTypes.includes("application/pdf") ? "JPG, PNG, or PDF" : "JPG or PNG";
  return z
    .custom<File>(isUploadedFile, `${label} must be a valid file.`)
    .refine((file) => file.size > 0, `${label} cannot be empty.`)
    .refine((file) => file.size <= MAX_DOCUMENT_BYTES, `${label} must be 2 MB or smaller.`)
    .refine((file) => allowedTypes.includes(file.type), `${label} must be a ${allowedLabel} file.`);
}

export const listLearnersQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  llReady: z.enum(["1", "true", "0", "false"]).optional(),
});

export const updateLearnerSchema = z
  .object({
    prefersWomanInstructor: z.boolean().optional(),
    pickupAddress: z.string().trim().max(300).nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    dateOfBirth: optionalDateOfBirthSchema,
    llrNumber: llrNumberSchema.nullable().optional(),
    llrIssueDate: z.union([optionalLlrIssueDateSchema, z.null()]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const signEnrollmentSchema = z.object({
  signatureDataUrl: z
    .string()
    .trim()
    .min(50, "Please draw your signature first.")
    .max(350_000, "Signature image is too large. Please clear and sign again.")
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, "Please sign using the signature pad."),
});

export const createLearnerSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    phone: mobilePhoneSchema,
    address: z.string().trim().max(300).optional(),
    pickupAddress: z.string().trim().max(300).optional(),
    vehicleType: z.enum(["CAR", "SCOOTER"]),
    dateOfBirth: optionalDateOfBirthSchema,
    llrNumber: llrNumberSchema,
    llrIssueDate: optionalLlrIssueDateSchema,
    prefersWomanInstructor: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.dateOfBirth) {
      const dobError = getDateOfBirthError(data.dateOfBirth, data.vehicleType);
      if (dobError) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: dobError,
          path: ["dateOfBirth"],
        });
      }
    }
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
  const pick = (key: string) => {
    const val = formData.get(key);
    if (isUploadedFile(val) && val.size === 0 && !val.name) {
      return undefined;
    }
    return val ?? undefined;
  };
  const idProof = pick("idProof");
  const addressProof = pick("addressProof");
  const photo = pick("photo");

  return {
    ...(idProof !== undefined ? { idProof } : {}),
    ...(addressProof !== undefined ? { addressProof } : {}),
    ...(photo !== undefined ? { photo } : {}),
  };
}

export type ListLearnersQuery = z.infer<typeof listLearnersQuerySchema>;
export type CreateLearnerInput = z.infer<typeof createLearnerSchema>;
export type UpdateLearnerInput = z.infer<typeof updateLearnerSchema>;
export type ConvertLearnerInput = z.infer<typeof convertLearnerSchema>;
export type UploadDocumentsInput = z.infer<typeof uploadDocumentsSchema>;
export type SignEnrollmentInput = z.infer<typeof signEnrollmentSchema>;
