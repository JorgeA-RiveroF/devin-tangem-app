import { describe, expect, it } from "vitest";
import {
  createContributionSchema,
  createNeedSchema,
  createOrganizationSchema,
  createProjectSchema,
  registerSchema,
  transitionContributionSchema,
} from "@/lib/schemas";

describe("Zod schemas", () => {
  describe("createContributionSchema (money-is-pledge-only)", () => {
    it("accepts a valid MONEY pledge with amountCents and ISO 4217 currency", () => {
      const parsed = createContributionSchema.parse({
        type: "MONEY",
        amountCents: 25000,
        currency: "USD",
        notes: "Pledge for catering",
      });
      expect(parsed.amountCents).toBe(25000);
      expect(parsed.currency).toBe("USD");
    });

    it("rejects MONEY pledge missing currency or non-positive amountCents", () => {
      expect(
        createContributionSchema.safeParse({
          type: "MONEY",
          amountCents: 0,
          currency: "USD",
        }).success,
      ).toBe(false);

      expect(
        createContributionSchema.safeParse({
          type: "MONEY",
          amountCents: 5000,
        }).success,
      ).toBe(false);

      expect(
        createContributionSchema.safeParse({
          type: "MONEY",
          amountCents: 5000,
          currency: "usd",
        }).success,
      ).toBe(false);

      expect(
        createContributionSchema.safeParse({
          type: "MONEY",
          amountCents: 5000,
          currency: "ZZZ",
        }).success,
      ).toBe(false);

      expect(
        createContributionSchema.safeParse({
          type: "MONEY",
          amountCents: 2_147_483_648,
          currency: "USD",
        }).success,
      ).toBe(false);
    });

    it("rejects extra payment/card fields via strict schema", () => {
      const result = createContributionSchema.safeParse({
        type: "MONEY",
        amountCents: 5000,
        currency: "USD",
        cardNumber: "4111111111111111",
      });
      expect(result.success).toBe(false);
    });

    it("accepts valid non-MONEY contribution and rejects amountCents on non-MONEY", () => {
      expect(
        createContributionSchema.safeParse({
          type: "SWAG",
          quantity: 50,
        }).success,
      ).toBe(true);

      expect(
        createContributionSchema.safeParse({
          type: "SWAG",
          quantity: 50,
          amountCents: 1000,
        }).success,
      ).toBe(false);
    });
  });

  describe("createNeedSchema", () => {
    it("validates MONEY vs non-MONEY need targets", () => {
      expect(
        createNeedSchema.safeParse({
          type: "MONEY",
          description: "Food budget",
          targetAmountCents: 100000,
          currency: "MXN",
        }).success,
      ).toBe(true);

      expect(
        createNeedSchema.safeParse({
          type: "VENUE",
          description: "Main hall",
          targetQuantity: 1,
        }).success,
      ).toBe(true);

      expect(
        createNeedSchema.safeParse({
          type: "VENUE",
          description: "Main hall",
          targetAmountCents: 1000,
        }).success,
      ).toBe(false);
    });
  });

  describe("createProjectSchema", () => {
    it("rejects endsAt before startsAt", () => {
      const result = createProjectSchema.safeParse({
        organizationId: "20000000-0000-4000-8000-000000000001",
        type: "EVENT",
        title: "Test Event",
        description: "Desc",
        location: "CDMX",
        startsAt: "2026-11-15T10:00:00Z",
        endsAt: "2026-11-14T10:00:00Z",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("registerSchema, createOrganizationSchema, transitionContributionSchema", () => {
    it("normalizes email to lowercase in registerSchema", () => {
      const parsed = registerSchema.parse({
        email: "User@Example.COM",
        password: "Password123!",
        name: "Jane Doe",
        role: "DONOR",
      });
      expect(parsed.email).toBe("user@example.com");
    });

    it("rejects passwords exceeding bcrypt 72-byte UTF-8 limit", () => {
      expect(
        registerSchema.safeParse({
          email: "long@example.com",
          password: "a".repeat(73),
          name: "Long Pass",
          role: "DONOR",
        }).success,
      ).toBe(false);

      expect(
        registerSchema.safeParse({
          email: "multibyte@example.com",
          password: "é".repeat(37), // 74 UTF-8 bytes
          name: "Multi Byte",
          role: "DONOR",
        }).success,
      ).toBe(false);
    });

    it("enforces kebab-case slug in createOrganizationSchema", () => {
      expect(
        createOrganizationSchema.safeParse({
          name: "My NGO",
          slug: "My NGO!",
          contactEmail: "hi@ngo.org",
        }).success,
      ).toBe(false);
    });

    it("accepts all valid contribution statuses so state machine handles invalid transitions with 409", () => {
      expect(
        transitionContributionSchema.safeParse({ status: "OFFERED" }).success,
      ).toBe(true);
      expect(
        transitionContributionSchema.safeParse({ status: "FULFILLED" }).success,
      ).toBe(true);
      expect(
        transitionContributionSchema.safeParse({ status: "UNKNOWN" }).success,
      ).toBe(false);
    });
  });
});
