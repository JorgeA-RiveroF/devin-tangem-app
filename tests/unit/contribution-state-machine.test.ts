import { describe, expect, it } from "vitest";
import type { ContributionStatus } from "@/db/schema";
import { AppError } from "@/lib/errors";
import {
  assertValidContributionTransition,
  type TransitionActorRole,
} from "@/services/contributions";

const ALL_STATUSES: ContributionStatus[] = [
  "OFFERED",
  "ACCEPTED",
  "REJECTED",
  "CANCELLED",
  "FULFILLED",
];

const VALID_EDGES: Array<{
  from: ContributionStatus;
  to: ContributionStatus;
  allowedActor: TransitionActorRole;
  forbiddenActor: TransitionActorRole;
}> = [
  {
    from: "OFFERED",
    to: "ACCEPTED",
    allowedActor: "NGO_ADMIN",
    forbiddenActor: "CONTRIBUTOR",
  },
  {
    from: "OFFERED",
    to: "REJECTED",
    allowedActor: "NGO_ADMIN",
    forbiddenActor: "CONTRIBUTOR",
  },
  {
    from: "OFFERED",
    to: "CANCELLED",
    allowedActor: "CONTRIBUTOR",
    forbiddenActor: "NGO_ADMIN",
  },
  {
    from: "ACCEPTED",
    to: "FULFILLED",
    allowedActor: "NGO_ADMIN",
    forbiddenActor: "CONTRIBUTOR",
  },
  {
    from: "ACCEPTED",
    to: "CANCELLED",
    allowedActor: "CONTRIBUTOR",
    forbiddenActor: "NGO_ADMIN",
  },
];

describe("assertValidContributionTransition", () => {
  describe("allowed transitions with authorized actor", () => {
    for (const edge of VALID_EDGES) {
      it(`allows ${edge.from} -> ${edge.to} by ${edge.allowedActor}`, () => {
        expect(() =>
          assertValidContributionTransition({
            from: edge.from,
            to: edge.to,
            actor: edge.allowedActor,
          }),
        ).not.toThrow();
      });
    }
  });

  describe("allowed transitions with unauthorized actor return 403 FORBIDDEN", () => {
    for (const edge of VALID_EDGES) {
      it(`rejects ${edge.from} -> ${edge.to} by ${edge.forbiddenActor} with 403 FORBIDDEN`, () => {
        try {
          assertValidContributionTransition({
            from: edge.from,
            to: edge.to,
            actor: edge.forbiddenActor,
          });
          expect.unreachable("Expected FORBIDDEN error");
        } catch (error) {
          expect(error).toBeInstanceOf(AppError);
          const appError = error as AppError;
          expect(appError.code).toBe("FORBIDDEN");
          expect(appError.status).toBe(403);
        }
      });
    }
  });

  describe("disallowed transitions return 409 INVALID_TRANSITION", () => {
    const validKeySet = new Set(VALID_EDGES.map((e) => `${e.from}->${e.to}`));

    for (const from of ALL_STATUSES) {
      for (const to of ALL_STATUSES) {
        if (validKeySet.has(`${from}->${to}`)) continue;

        for (const actor of ["NGO_ADMIN", "CONTRIBUTOR"] as const) {
          it(`rejects ${from} -> ${to} by ${actor} with 409 INVALID_TRANSITION`, () => {
            try {
              assertValidContributionTransition({ from, to, actor });
              expect.unreachable("Expected INVALID_TRANSITION error");
            } catch (error) {
              expect(error).toBeInstanceOf(AppError);
              const appError = error as AppError;
              expect(appError.code).toBe("INVALID_TRANSITION");
              expect(appError.status).toBe(409);
            }
          });
        }
      }
    }
  });
});
