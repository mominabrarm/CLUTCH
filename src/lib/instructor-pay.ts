import { Prisma } from "@prisma/client";

export type PayLessonSlice = {
  startsAt: Date;
  endsAt: Date;
  status: string;
};

export function calculateInstructorPay(
  lessons: PayLessonSlice[],
  hourlyRate: string | number | Prisma.Decimal
): {
  completedCount: number;
  noShowCount: number;
  taughtCount: number;
  hours: number;
  hourlyRate: string;
  pay: string;
} {
  let completedCount = 0;
  let noShowCount = 0;
  let totalSeconds = 0;

  for (const lesson of lessons) {
    if (lesson.status === "COMPLETED") {
      completedCount += 1;
      totalSeconds += Math.max(0, (lesson.endsAt.getTime() - lesson.startsAt.getTime()) / 1000);
    } else if (lesson.status === "NO_SHOW") {
      noShowCount += 1;
      totalSeconds += Math.max(0, (lesson.endsAt.getTime() - lesson.startsAt.getTime()) / 1000);
    }
  }

  const rateDec = new Prisma.Decimal(hourlyRate);
  const hoursDec = new Prisma.Decimal(totalSeconds).div(3600);
  const payDec = hoursDec.mul(rateDec).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

  return {
    completedCount,
    noShowCount,
    taughtCount: completedCount + noShowCount,
    hours: Number(hoursDec.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toFixed(2)),
    hourlyRate: rateDec.toFixed(2),
    pay: payDec.toFixed(2),
  };
}
