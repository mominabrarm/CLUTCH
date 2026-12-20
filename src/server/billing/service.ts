import { InvoiceLineType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { firstName, publish } from "@/lib/events";
import { formatRupees } from "@/lib/format";
import type { Session } from "@/lib/auth/session";
import { getSchoolProfile } from "@/server/catalog/service";
import type {
  CreateInvoiceInput,
  ListInvoicesQuery,
  RecordPaymentInput,
} from "@/server/billing/schemas";

const ZERO = new Prisma.Decimal("0");
const GST_RATE = new Prisma.Decimal("18");
const HUNDRED = new Prisma.Decimal("100");
const MAX_INVOICE_CREATE_ATTEMPTS = 2;

const invoiceInclude = {
  enrollment: {
    select: {
      learnerId: true,
      learner: { select: { name: true } },
      course: { select: { name: true } },
    },
  },
  lines: {
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  },
  payments: {
    orderBy: [{ paidAt: "asc" as const }, { id: "asc" as const }],
  },
} satisfies Prisma.InvoiceInclude;

type InvoiceWithRelations = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

type DraftLineInput = {
  lessonId: string | null;
  lineType: InvoiceLineType;
  description: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
  isTaxable: boolean;
};

type ComputedLine = DraftLineInput & {
  baseAmount: Prisma.Decimal;
  gstRate: Prisma.Decimal;
  gstAmount: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
};

type SchoolHeader = {
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolGstin: string | null;
};

export type InvoiceDto = {
  id: string;
  number: string;
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolGstin: string | null;
  learnerId: string;
  learnerName: string;
  courseName: string;
  status: string;
  taxableSubtotal: string;
  gstTotal: string;
  govtFeeTotal: string;
  grandTotal: string;
  paidTotal: string;
  balance: string;
  issuedAt: string | null;
  lines: Array<{
    lineType: string;
    description: string;
    quantity: number;
    unitPrice: string;
    isTaxable: boolean;
    gstRate: string;
    gstAmount: string;
    lineTotal: string;
  }>;
  payments: Array<{
    amount: string;
    method: string;
    paidAt: string;
  }>;
};

function roundMoney(amount: Prisma.Decimal): Prisma.Decimal {
  return amount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

function computeLine(line: DraftLineInput): ComputedLine {
  const baseAmount = roundMoney(line.unitPrice.mul(line.quantity));
  const gstRate = line.isTaxable ? GST_RATE : ZERO;
  const gstAmount = line.isTaxable ? roundMoney(baseAmount.mul(GST_RATE).div(HUNDRED)) : ZERO;
  const lineTotal = roundMoney(baseAmount.plus(gstAmount));

  return {
    ...line,
    baseAmount,
    gstRate,
    gstAmount,
    lineTotal,
  };
}

function computeInvoiceTotals(lines: ComputedLine[]) {
  let taxableSubtotal = ZERO;
  let gstTotal = ZERO;
  let govtFeeTotal = ZERO;

  for (const line of lines) {
    if (line.isTaxable) {
      taxableSubtotal = taxableSubtotal.plus(line.baseAmount);
      gstTotal = gstTotal.plus(line.gstAmount);
    } else {
      govtFeeTotal = govtFeeTotal.plus(line.baseAmount);
    }
  }

  const roundedTaxable = roundMoney(taxableSubtotal);
  const roundedGst = roundMoney(gstTotal);
  const roundedGovtFee = roundMoney(govtFeeTotal);

  return {
    taxableSubtotal: roundedTaxable,
    gstTotal: roundedGst,
    govtFeeTotal: roundedGovtFee,
    grandTotal: roundMoney(roundedTaxable.plus(roundedGst).plus(roundedGovtFee)),
  };
}

function sumPayments(payments: Array<{ amount: Prisma.Decimal }>): Prisma.Decimal {
  return roundMoney(payments.reduce((total, payment) => total.plus(payment.amount), ZERO));
}

async function loadSchoolHeader(): Promise<SchoolHeader> {
  const school = await getSchoolProfile();
  return {
    schoolName: school.name,
    schoolAddress: school.address,
    schoolPhone: school.phone,
    schoolGstin: school.gstin,
  };
}

function formatInvoice(invoice: InvoiceWithRelations, school: SchoolHeader): InvoiceDto {
  const paidTotal = sumPayments(invoice.payments);
  const balance = roundMoney(invoice.grandTotal.minus(paidTotal));

  return {
    id: invoice.id,
    number: invoice.number,
    schoolName: school.schoolName,
    schoolAddress: school.schoolAddress,
    schoolPhone: school.schoolPhone,
    schoolGstin: school.schoolGstin,
    learnerId: invoice.enrollment.learnerId,
    learnerName: invoice.enrollment.learner.name,
    courseName: invoice.enrollment.course.name,
    status: invoice.status,
    taxableSubtotal: invoice.taxableSubtotal.toFixed(2),
    gstTotal: invoice.gstTotal.toFixed(2),
    govtFeeTotal: invoice.govtFeeTotal.toFixed(2),
    grandTotal: invoice.grandTotal.toFixed(2),
    paidTotal: paidTotal.toFixed(2),
    balance: balance.toFixed(2),
    issuedAt: invoice.issuedAt ? invoice.issuedAt.toISOString() : null,
    lines: invoice.lines.map((line) => ({
      lineType: line.lineType,
      description: line.description,
      quantity: line.quantity,
      unitPrice: line.unitPrice.toFixed(2),
      isTaxable: line.isTaxable,
      gstRate: line.gstRate.toFixed(2),
      gstAmount: line.gstAmount.toFixed(2),
      lineTotal: line.lineTotal.toFixed(2),
    })),
    payments: invoice.payments.map((payment) => ({
      amount: payment.amount.toFixed(2),
      method: payment.method,
      paidAt: payment.paidAt.toISOString(),
    })),
  };
}

function getUniqueTargetFields(error: unknown): string[] | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return null;
  }
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.filter((value): value is string => typeof value === "string");
  }
  if (typeof target === "string") {
    return [target];
  }
  return [];
}

async function generateInvoiceNumber(tx: Prisma.TransactionClient): Promise<string> {
  const year = new Date().getUTCFullYear();
  const prefix = `INV-${year}-`;
  const latest = await tx.invoice.findFirst({
    where: { number: { startsWith: prefix } },
    orderBy: { number: "desc" },
    select: { number: true },
  });

  let nextSequence = 1;
  if (latest) {
    const parsed = Number.parseInt(latest.number.slice(prefix.length), 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSequence = parsed + 1;
    }
  }

  return `${prefix}${String(nextSequence).padStart(4, "0")}`;
}

export async function createDraftInvoice(input: CreateInvoiceInput): Promise<InvoiceDto> {
  const govtFeeAmount = input.govtFeeAmount
    ? roundMoney(new Prisma.Decimal(input.govtFeeAmount))
    : null;

  for (let attempt = 0; attempt < MAX_INVOICE_CREATE_ATTEMPTS; attempt += 1) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        const enrollment = await tx.enrollment.findUnique({
          where: { id: input.enrollmentId },
          select: {
            id: true,
            course: {
              select: {
                name: true,
                price: true,
                extraLessonPrice: true,
              },
            },
          },
        });

        if (!enrollment) {
          throw new AppError("NOT_FOUND", 404, "We could not find that enrollment.");
        }

        const existingCourseFee = await tx.invoiceLine.findFirst({
          where: {
            lineType: "COURSE_FEE",
            invoice: { enrollmentId: enrollment.id },
          },
          select: { id: true },
        });

        const extraLessons = await tx.lesson.findMany({
          where: {
            enrollmentId: enrollment.id,
            isExtra: true,
            status: { not: "CANCELLED_FREE" },
            invoiceLine: { is: null },
          },
          orderBy: { startsAt: "asc" },
          select: { id: true, chargeAmount: true },
        });

        const isRefresherCourse = enrollment.course.name.toLowerCase().includes("refresher");
        const draftLines: DraftLineInput[] = [];

        if (!existingCourseFee) {
          draftLines.push({
            lessonId: null,
            lineType: "COURSE_FEE",
            description: `${enrollment.course.name} fee`,
            quantity: 1,
            unitPrice: roundMoney(enrollment.course.price),
            isTaxable: true,
          });
        }

        for (const lesson of extraLessons) {
          const unitPrice = lesson.chargeAmount.gt(ZERO)
            ? roundMoney(lesson.chargeAmount)
            : roundMoney(enrollment.course.extraLessonPrice);
          draftLines.push({
            lessonId: lesson.id,
            lineType: isRefresherCourse ? "REFRESHER" : "EXTRA_LESSON",
            description: isRefresherCourse ? "Refresher lesson" : "Extra lesson",
            quantity: 1,
            unitPrice,
            isTaxable: true,
          });
        }

        if (govtFeeAmount && govtFeeAmount.gt(ZERO)) {
          draftLines.push({
            lessonId: null,
            lineType: "GOVT_FEE",
            description: "Government licence fee",
            quantity: 1,
            unitPrice: govtFeeAmount,
            isTaxable: false,
          });
        }

        if (draftLines.length === 0) {
          throw new AppError(
            "VALIDATION_FAILED",
            400,
            "There are no unbilled course fees, extra lessons, or government fees for this enrollment."
          );
        }

        const computedLines = draftLines.map(computeLine);
        const totals = computeInvoiceTotals(computedLines);
        const invoiceNumber = await generateInvoiceNumber(tx);

        return tx.invoice.create({
          data: {
            number: invoiceNumber,
            enrollmentId: enrollment.id,
            status: "DRAFT",
            issuedAt: null,
            taxableSubtotal: totals.taxableSubtotal,
            gstTotal: totals.gstTotal,
            govtFeeTotal: totals.govtFeeTotal,
            grandTotal: totals.grandTotal,
            lines: {
              create: computedLines.map((line) => ({
                lessonId: line.lessonId,
                lineType: line.lineType,
                description: line.description,
                quantity: line.quantity,
                unitPrice: line.unitPrice,
                isTaxable: line.isTaxable,
                gstRate: line.gstRate,
                gstAmount: line.gstAmount,
                lineTotal: line.lineTotal,
              })),
            },
          },
          include: invoiceInclude,
        });
      });

      return formatInvoice(created, await loadSchoolHeader());
    } catch (error) {
      const targetFields = getUniqueTargetFields(error);
      if (!targetFields) {
        throw error;
      }
      if (targetFields.includes("number") && attempt === 0) {
        continue;
      }
      if (targetFields.includes("lesson_id") || targetFields.includes("lessonId")) {
        throw new AppError(
          "VALIDATION_FAILED",
          400,
          "One or more extra lessons are already on another invoice."
        );
      }
      throw error;
    }
  }

  throw new AppError(
    "VALIDATION_FAILED",
    400,
    "Could not generate a new invoice number. Please try again."
  );
}

export async function issueInvoice(invoiceId: string): Promise<InvoiceDto> {
  const issued = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: invoiceId },
      select: {
        id: true,
        status: true,
        lines: {
          select: {
            id: true,
            lessonId: true,
            lineType: true,
            description: true,
            quantity: true,
            unitPrice: true,
            isTaxable: true,
          },
        },
      },
    });

    if (!invoice) {
      throw new AppError("NOT_FOUND", 404, "We could not find that invoice.");
    }

    if (invoice.status !== "DRAFT") {
      throw new AppError("ILLEGAL_TRANSITION", 409, "Only a draft invoice can be issued.");
    }

    const computedPairs = invoice.lines.map((line) => ({
      id: line.id,
      computed: computeLine({
        lessonId: line.lessonId,
        lineType: line.lineType,
        description: line.description,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        isTaxable: line.isTaxable,
      }),
    }));

    for (const pair of computedPairs) {
      await tx.invoiceLine.update({
        where: { id: pair.id },
        data: {
          gstRate: pair.computed.gstRate,
          gstAmount: pair.computed.gstAmount,
          lineTotal: pair.computed.lineTotal,
        },
      });
    }

    const totals = computeInvoiceTotals(computedPairs.map((pair) => pair.computed));
    const claimed = await tx.invoice.updateMany({
      where: { id: invoice.id, status: "DRAFT" },
      data: {
        status: "ISSUED",
        issuedAt: new Date(),
        taxableSubtotal: totals.taxableSubtotal,
        gstTotal: totals.gstTotal,
        govtFeeTotal: totals.govtFeeTotal,
        grandTotal: totals.grandTotal,
      },
    });

    if (claimed.count === 0) {
      throw new AppError("ILLEGAL_TRANSITION", 409, "This invoice has already been issued.");
    }

    return tx.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      include: invoiceInclude,
    });
  });

  publish({
    type: "invoice.issued",
    at: new Date().toISOString(),
    learnerId: issued.enrollment.learnerId,
    invoiceId: issued.id,
    message: `New invoice issued for ${firstName(issued.enrollment.learner.name)}.`,
  });

  return formatInvoice(issued, await loadSchoolHeader());
}

export async function recordPayment(
  invoiceId: string,
  input: RecordPaymentInput
): Promise<InvoiceDto> {
  const paymentAmount = roundMoney(new Prisma.Decimal(input.amount));
  if (paymentAmount.lte(ZERO)) {
    throw new AppError("VALIDATION_FAILED", 400, "Enter a payment amount greater than zero.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM invoices WHERE id = ${invoiceId} FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new AppError("NOT_FOUND", 404, "We could not find that invoice.");
    }

    const invoice = await tx.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      select: {
        id: true,
        status: true,
        grandTotal: true,
        payments: { select: { amount: true } },
      },
    });

    if (invoice.status !== "ISSUED" && invoice.status !== "PART_PAID") {
      throw new AppError(
        "VALIDATION_FAILED",
        400,
        "Issue the invoice first before recording a payment. Paid invoices cannot take more payments."
      );
    }

    const paidTotal = sumPayments(invoice.payments);
    const balance = roundMoney(invoice.grandTotal.minus(paidTotal));

    if (paymentAmount.gt(balance)) {
      throw new AppError(
        "VALIDATION_FAILED",
        400,
        `This payment exceeds the remaining balance of ${formatRupees(balance.toFixed(2))}.`
      );
    }

    await tx.payment.create({
      data: {
        invoiceId: invoice.id,
        amount: paymentAmount,
        method: input.method,
        paidAt: new Date(),
      },
    });

    const nextBalance = roundMoney(balance.minus(paymentAmount));
    const nextStatus = nextBalance.isZero() ? "PAID" : "PART_PAID";

    await tx.invoice.update({
      where: { id: invoice.id },
      data: { status: nextStatus },
    });

    return tx.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      include: invoiceInclude,
    });
  });

  publish({
    type: "payment.recorded",
    at: new Date().toISOString(),
    learnerId: updated.enrollment.learnerId,
    invoiceId: updated.id,
    message: `Payment recorded for ${firstName(updated.enrollment.learner.name)}.`,
  });

  return formatInvoice(updated, await loadSchoolHeader());
}

export async function listInvoices(
  query: ListInvoicesQuery,
  session: Session
): Promise<{ items: InvoiceDto[] }> {
  if (session.role === "LEARNER") {
    if (!session.learnerId) {
      throw new AppError("FORBIDDEN", 403, "Your account is not linked to a learner profile.");
    }
    if (query.learnerId && query.learnerId !== session.learnerId) {
      throw new AppError("FORBIDDEN", 403, "You can only view your own invoices.");
    }
  }

  const scopedLearnerId = session.role === "LEARNER" ? session.learnerId : query.learnerId;

  const invoices = await prisma.invoice.findMany({
    where: {
      ...(query.status ? { status: query.status } : {}),
      ...(scopedLearnerId ? { enrollment: { learnerId: scopedLearnerId } } : {}),
    },
    include: invoiceInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  const school = await loadSchoolHeader();
  return { items: invoices.map((invoice) => formatInvoice(invoice, school)) };
}

export async function getInvoiceById(invoiceId: string, session: Session): Promise<InvoiceDto> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: invoiceInclude,
  });

  if (!invoice) {
    throw new AppError("NOT_FOUND", 404, "We could not find that invoice.");
  }

  if (
    session.role === "LEARNER" &&
    (!session.learnerId || invoice.enrollment.learnerId !== session.learnerId)
  ) {
    throw new AppError("FORBIDDEN", 403, "You can only view your own invoices.");
  }

  return formatInvoice(invoice, await loadSchoolHeader());
}

export async function getLearnerDues(
  client: Prisma.TransactionClient | typeof prisma,
  learnerId: string
): Promise<Prisma.Decimal> {
  const invoices = await client.invoice.findMany({
    where: {
      enrollment: { learnerId },
      status: { in: ["ISSUED", "PART_PAID"] },
    },
    select: {
      grandTotal: true,
      payments: { select: { amount: true } },
    },
  });

  let dues = ZERO;
  for (const invoice of invoices) {
    const balance = roundMoney(invoice.grandTotal.minus(sumPayments(invoice.payments)));
    if (balance.gt(ZERO)) {
      dues = dues.plus(balance);
    }
  }

  return roundMoney(dues);
}
