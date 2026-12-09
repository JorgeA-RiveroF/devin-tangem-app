import { describe, expect, it } from "vitest";
import { computeNeedProgress } from "@/services/needs";

describe("computeNeedProgress", () => {
  it("computes 0% progress when no contributions exist", () => {
    const progress = computeNeedProgress(
      { type: "MONEY", targetAmountCents: 100000, targetQuantity: null },
      [],
    );
    expect(progress).toEqual({
      target: 100000,
      committed: 0,
      fulfilled: 0,
      remaining: 100000,
      percentCovered: 0,
      isCovered: false,
    });
  });

  it("counts only ACCEPTED and FULFILLED toward committed and ignores OFFERED/REJECTED/CANCELLED", () => {
    const progress = computeNeedProgress(
      { type: "MONEY", targetAmountCents: 100000, targetQuantity: null },
      [
        { status: "OFFERED", amountCents: 50000, quantity: null },
        { status: "REJECTED", amountCents: 30000, quantity: null },
        { status: "CANCELLED", amountCents: 20000, quantity: null },
        { status: "ACCEPTED", amountCents: 25000, quantity: null },
        { status: "FULFILLED", amountCents: 35000, quantity: null },
      ],
    );
    expect(progress).toEqual({
      target: 100000,
      committed: 60000,
      fulfilled: 35000,
      remaining: 40000,
      percentCovered: 60,
      isCovered: false,
    });
  });

  it("marks non-MONEY need as covered when committed reaches target", () => {
    const progress = computeNeedProgress(
      { type: "SWAG", targetAmountCents: null, targetQuantity: 50 },
      [
        { status: "ACCEPTED", amountCents: null, quantity: 20 },
        { status: "FULFILLED", amountCents: null, quantity: 30 },
      ],
    );
    expect(progress).toEqual({
      target: 50,
      committed: 50,
      fulfilled: 30,
      remaining: 0,
      percentCovered: 100,
      isCovered: true,
    });
  });
});
