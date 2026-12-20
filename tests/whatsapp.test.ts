import { describe, expect, it } from "vitest";
import {
  buildDebtorWhatsAppUrl,
  buildInvoiceWhatsAppUrl,
  buildLessonReminderWhatsAppUrl,
  buildWhatsAppUrl,
  normalizeWhatsAppPhone,
} from "@/lib/whatsapp";

describe("WhatsApp link helper", () => {
  it("strips non-digits and prefixes 91 for 10-digit Indian mobile numbers", () => {
    expect(normalizeWhatsAppPhone("9820000201")).toBe("919820000201");
    expect(normalizeWhatsAppPhone("98200-00201")).toBe("919820000201");
    expect(normalizeWhatsAppPhone("(98200) 00201")).toBe("919820000201");
    expect(normalizeWhatsAppPhone("+91 98200 00201")).toBe("919820000201");
    expect(normalizeWhatsAppPhone("020 2567 8900")).toBe("02025678900");
    expect(normalizeWhatsAppPhone("   ")).toBeNull();
  });

  it("builds a properly URL-encoded wa.me link", () => {
    const url = buildWhatsAppUrl("98200-00201", "Hello & welcome!");
    expect(url).toBe("https://wa.me/919820000201?text=Hello%20%26%20welcome!");
    expect(buildWhatsAppUrl("no-digits", "Hi")).toBeNull();
  });

  it("formats invoice WhatsApp bill messages accurately", () => {
    const url = buildInvoiceWhatsAppUrl({
      phone: "9820000201",
      learnerName: "Aarav Mehta",
      invoiceNumber: "FG-2026-0001",
      grandTotal: "7670.00",
      paidTotal: "2000.00",
      balance: "5670.00",
      schoolName: "FirstGear Driving School",
      schoolPhone: "020 2567 8900",
    });

    expect(url).not.toBeNull();
    const parsed = new URL(String(url));
    expect(parsed.origin + parsed.pathname).toBe("https://wa.me/919820000201");
    expect(parsed.searchParams.get("text")).toBe(
      "Hi Aarav Mehta, your FirstGear Driving School bill FG-2026-0001 is ₹7670.00. Paid ₹2000.00, balance ₹5670.00. – FirstGear, 020 2567 8900"
    );
  });

  it("formats lesson reminder WhatsApp messages with and without pickup", () => {
    const withPickup = buildLessonReminderWhatsAppUrl({
      phone: "+91 98200-00201",
      learnerName: "Aarav Mehta",
      date: "20 Dec 2026",
      time: "07:00 am",
      instructorName: "Meera Deshmukh",
      vehicleName: "Car 1",
      pickupAddress: "Paud Road, Kothrud",
      schoolName: "FirstGear Driving School",
    });

    const parsedWith = new URL(String(withPickup));
    expect(parsedWith.origin + parsedWith.pathname).toBe("https://wa.me/919820000201");
    expect(parsedWith.searchParams.get("text")).toBe(
      "Hi Aarav Mehta, reminder: your driving lesson is on 20 Dec 2026 at 07:00 am with Meera Deshmukh, Car 1. Pickup: Paud Road, Kothrud. Free cancellation up to 3 hours before. – FirstGear"
    );

    const withoutPickup = buildLessonReminderWhatsAppUrl({
      phone: "9820000201",
      learnerName: "Aarav Mehta",
      date: "20 Dec 2026",
      time: "07:00 am",
      instructorName: "Meera Deshmukh",
      vehicleName: "Car 1",
    });
    const parsedWithout = new URL(String(withoutPickup));
    expect(parsedWithout.searchParams.get("text")).toBe(
      "Hi Aarav Mehta, reminder: your driving lesson is on 20 Dec 2026 at 07:00 am with Meera Deshmukh, Car 1. Free cancellation up to 3 hours before. – Clutch"
    );
  });

  it("formats polite debtor reminder WhatsApp links", () => {
    const url = buildDebtorWhatsAppUrl({
      phone: "9820000211",
      learnerName: "Omkar Kale",
      balance: "531.00",
      schoolName: "FirstGear Driving School",
      schoolPhone: "020 2567 8900",
    });
    const parsed = new URL(String(url));
    expect(parsed.origin + parsed.pathname).toBe("https://wa.me/919820000211");
    expect(parsed.searchParams.get("text")).toBe(
      "Hi Omkar Kale, gentle reminder from FirstGear Driving School: your pending balance is ₹531.00. Please clear it when convenient. – FirstGear, 020 2567 8900"
    );
  });
});
