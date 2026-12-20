"use client";

import { CheckCircle2, Circle, FileText } from "lucide-react";
import type { DocumentChecklist, LearnerDocument } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDateTimeIST } from "@/lib/format";

type DocumentChecklistCardProps = {
  checklist?: DocumentChecklist;
  documents?: LearnerDocument[];
  signedAt?: string | null;
  signatureDataUrl?: string | null;
  onUploadClick?: () => void;
  onSignClick?: () => void;
};

const DOC_LABELS: Record<LearnerDocument["type"], string> = {
  ID_PROOF: "ID proof",
  ADDRESS_PROOF: "Address proof",
  PHOTO: "Photo",
};

export function DocumentChecklistCard({
  checklist,
  documents = [],
  signedAt,
  signatureDataUrl,
  onUploadClick,
  onSignClick,
}: DocumentChecklistCardProps) {
  const safeChecklist: DocumentChecklist = checklist ?? {
    idProof: documents.some((d) => d.type === "ID_PROOF"),
    addressProof: documents.some((d) => d.type === "ADDRESS_PROOF"),
    photo: documents.some((d) => d.type === "PHOTO"),
    signed: Boolean(signedAt),
    allComplete: false,
  };
  const allComplete =
    safeChecklist.idProof &&
    safeChecklist.addressProof &&
    safeChecklist.photo &&
    safeChecklist.signed;

  const items = [
    { key: "id", label: "ID", done: safeChecklist.idProof },
    { key: "address", label: "Address", done: safeChecklist.addressProof },
    { key: "photo", label: "Photo", done: safeChecklist.photo },
    { key: "signed", label: "Signed", done: safeChecklist.signed },
  ];

  return (
    <Card className={allComplete ? undefined : "border-l-4 border-l-amber-500"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-[#111111]">Documents and e-sign</h2>
          <Badge variant={allComplete ? "success" : "warning"}>
            {allComplete ? "All complete" : "Documents pending"}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          {onUploadClick ? (
            <Button onClick={onUploadClick} size="small" variant="secondary">
              Upload documents
            </Button>
          ) : null}
          {onSignClick ? (
            <Button onClick={onSignClick} size="small" variant={safeChecklist.signed ? "secondary" : "primary"}>
              {safeChecklist.signed ? "Update signature" : "Sign enrollment"}
            </Button>
          ) : null}
        </div>
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {items.map((item) => (
          <li
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${
              item.done
                ? "border-green-200 bg-green-50 text-green-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
            key={item.key}
          >
            {item.done ? (
              <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-green-700" />
            ) : (
              <Circle aria-hidden="true" className="size-4 shrink-0 text-amber-600" />
            )}
            <span>
              {item.label} {item.done ? "✓" : "pending"}
            </span>
          </li>
        ))}
      </ul>

      {documents.length > 0 ? (
        <ul className="mt-4 divide-y divide-[#E5E7EB] rounded-lg border border-[#E5E7EB]">
          {documents.map((doc) => (
            <li
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
              key={doc.id}
            >
              <div className="flex min-w-0 items-center gap-2">
                <FileText aria-hidden="true" className="size-4 shrink-0 text-[#4B5563]" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-[#111111]">
                    {DOC_LABELS[doc.type]} · {doc.fileName}
                  </p>
                  <p className="text-xs text-[#4B5563] tabular-nums">
                    Uploaded {formatDateTimeIST(doc.createdAt)}
                  </p>
                </div>
              </div>
              <a
                className="text-xs font-medium text-primary hover:underline"
                href={doc.url}
                rel="noopener noreferrer"
                target="_blank"
              >
                View file
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {signatureDataUrl ? (
        <div className="mt-4 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] p-3">
          <p className="text-xs font-medium text-[#374151]">
            Enrollment signature
            {signedAt ? ` · Signed ${formatDateTimeIST(signedAt)}` : ""}
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt="Learner enrollment signature"
            className="mt-2 h-20 rounded border border-[#E5E7EB] bg-white object-contain p-1"
            src={signatureDataUrl}
          />
        </div>
      ) : null}

      <p className="mt-3 text-xs font-medium text-[#4B5563]">Originals are verified at the RTO.</p>
    </Card>
  );
}
