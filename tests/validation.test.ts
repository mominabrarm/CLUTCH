import { describe, expect, it } from "vitest";
import { apiRequest, loginAs, readErrorBody } from "./helpers";
import {
  getBookingDateError,
  getDateOfBirthError,
  getLlrIssueDateError,
  indianPlateSchema,
  lessonDurationSchema,
  llrNumberSchema,
  loginIdentifierSchema,
  mobilePhoneSchema,
  normalizePlateInput,
  optionalEmailSchema,
  optionalGstinSchema,
  passwordSchema,
  personNameSchema,
  pickupAddressSchema,
  positiveMoneySchema,
  sanitizeMobileInput,
  schoolPhoneSchema,
} from "@/lib/validation";

describe("shared validation rules", () => {
  it("validates 10-digit Indian mobiles, login identifier, and school landline", () => {
    expect(sanitizeMobileInput("98a20-00 02019")).toBe("9820000201");
    expect(mobilePhoneSchema.safeParse("9820000201").success).toBe(true);
    expect(mobilePhoneSchema.safeParse("6000000000").success).toBe(true);
    expect(mobilePhoneSchema.safeParse("5820000201").success).toBe(false);
    expect(mobilePhoneSchema.safeParse("982000020").success).toBe(false);

    const shortDigitsLogin = loginIdentifierSchema.safeParse("12345");
    expect(shortDigitsLogin.success).toBe(false);
    if (!shortDigitsLogin.success) {
      expect(shortDigitsLogin.error.issues[0]?.message).toBe("Enter your 10-digit mobile number");
    }

    const lowPrefixLogin = loginIdentifierSchema.safeParse("5123456789");
    expect(lowPrefixLogin.success).toBe(false);
    if (!lowPrefixLogin.success) {
      expect(lowPrefixLogin.error.issues[0]?.message).toBe("Enter your 10-digit mobile number");
    }

    expect(loginIdentifierSchema.safeParse("owner@firstgear.local").success).toBe(true);
    expect(loginIdentifierSchema.safeParse("9820000001").success).toBe(true);
    expect(loginIdentifierSchema.safeParse("bad-email").success).toBe(false);

    expect(schoolPhoneSchema.safeParse("020 2567 8900").success).toBe(true);
    expect(schoolPhoneSchema.safeParse("9820000001").success).toBe(true);
    expect(schoolPhoneSchema.safeParse("12345").success).toBe(false);
  });

  it("requires passwords with 8+ characters, a letter, and a number", () => {
    expect(passwordSchema.safeParse("Clutch@123").success).toBe(true);
    expect(passwordSchema.safeParse("pilot2026").success).toBe(true);
    expect(passwordSchema.safeParse("Abc123").success).toBe(false);
    expect(passwordSchema.safeParse("OnlyLettersHere").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(false);
  });

  it("enforces age 18 for car courses and age 16 for scooter courses", () => {
    const refToday = "2026-12-20";
    expect(getDateOfBirthError("2027-01-01", "CAR", refToday)).toBe(
      "Date of birth cannot be in the future."
    );
    expect(getDateOfBirthError("2008-12-20", "CAR", refToday)).toBeNull();
    expect(getDateOfBirthError("2008-12-21", "CAR", refToday)).toBe(
      "Must be at least 18 years old for a car course."
    );
    expect(getDateOfBirthError("2010-12-20", "SCOOTER", refToday)).toBeNull();
    expect(getDateOfBirthError("2010-12-21", "SCOOTER", refToday)).toBe(
      "Must be at least 16 years old for a scooter course."
    );
  });

  it("normalizes and validates Indian vehicle number plates", () => {
    expect(normalizePlateInput("mh 12-fg 0107")).toBe("MH12FG0107");
    const valid = indianPlateSchema.safeParse("mh 12 fg 0107");
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data).toBe("MH12FG0107");
    }

    expect(indianPlateSchema.safeParse("MH12FG0107").success).toBe(true);
    expect(indianPlateSchema.safeParse("MH12A1234").success).toBe(true);
    expect(indianPlateSchema.safeParse("MH12OVL1234").success).toBe(false);
    expect(indianPlateSchema.safeParse("INVALID").success).toBe(false);
  });

  it("validates names, email, LLR fields, money, pickup, GSTIN, dates, and duration", () => {
    expect(personNameSchema.safeParse("  Aarav O'Mehta Jr. ").success).toBe(true);
    expect(personNameSchema.safeParse("A").success).toBe(false);
    expect(personNameSchema.safeParse("User 123").success).toBe(false);

    expect(optionalEmailSchema.safeParse(" ").data).toBeUndefined();
    expect(optionalEmailSchema.safeParse("not-email").success).toBe(false);

    expect(llrNumberSchema.safeParse("mh12/2026/001234").data).toBe("MH12/2026/001234");
    expect(llrNumberSchema.safeParse("123").success).toBe(false);
    expect(llrNumberSchema.safeParse("MH12-bad").success).toBe(false);

    expect(getLlrIssueDateError("2026-12-21", "2026-12-20")).toBe(
      "LLR issue date cannot be in the future."
    );
    expect(getLlrIssueDateError("2026-12-01", "2026-12-20")).toBeNull();

    expect(positiveMoneySchema.safeParse("1000000.00").success).toBe(true);
    expect(positiveMoneySchema.safeParse("0.00").success).toBe(false);
    expect(positiveMoneySchema.safeParse("1000000.01").success).toBe(false);
    expect(positiveMoneySchema.safeParse("450.123").success).toBe(false);

    expect(pickupAddressSchema.safeParse("Paud Road, Kothrud").success).toBe(true);
    expect(pickupAddressSchema.safeParse("Home").success).toBe(false);

    expect(optionalGstinSchema.safeParse("27abcde1234f1z5").data).toBe("27ABCDE1234F1Z5");
    expect(optionalGstinSchema.safeParse("BADGSTIN").success).toBe(false);

    expect(getBookingDateError("2026-12-19", "2026-12-20")).toBe(
      "Booking date cannot be in the past."
    );
    expect(getBookingDateError("2026-12-20", "2026-12-20")).toBeNull();

    expect(lessonDurationSchema.safeParse(45).success).toBe(true);
    expect(lessonDurationSchema.safeParse(15).success).toBe(false);
    expect(lessonDurationSchema.safeParse(125).success).toBe(false);
    expect(lessonDurationSchema.safeParse(42).success).toBe(false);
  });

  it("enforces login mobile error and duplicate mobile error via the live API", async () => {
    const badLogin = await apiRequest("/api/auth/login", {
      method: "POST",
      body: { identifier: "12345", password: "Clutch@123" },
    });
    expect(badLogin.status).toBe(400);
    expect(readErrorBody(badLogin.body).message).toContain("Enter your 10-digit mobile number");

    const ownerCookie = await loginAs(
      process.env.TEST_OWNER_IDENTIFIER ?? "9820000001",
      process.env.TEST_OWNER_PASSWORD ?? "Clutch@123"
    );

    const dupUser = await apiRequest("/api/users", {
      method: "POST",
      cookie: ownerCookie,
      body: {
        name: "Duplicate User",
        phone: "9820000002",
        role: "STAFF",
        password: "Password@123",
      },
    });
    expect(dupUser.status).toBe(400);
    expect(readErrorBody(dupUser.body).message).toBe("This mobile number is already registered");

    const weakPassword = await apiRequest("/api/users", {
      method: "POST",
      cookie: ownerCookie,
      body: {
        name: "Weak Pass User",
        phone: "9876543210",
        role: "STAFF",
        password: "OnlyLettersPassword",
      },
    });
    expect(weakPassword.status).toBe(400);
    expect(readErrorBody(weakPassword.body).message).toContain("letter and a number");
  });
});
