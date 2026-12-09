import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { organizations, users } from "@/db/schema";
import type { SessionActor } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { registerUser } from "@/services/auth";
import {
  createContribution,
  listMyContributions,
  listProjectContributions,
  transitionContributionStatus,
} from "@/services/contributions";
import { createNeed, deleteNeed } from "@/services/needs";
import {
  createOrganization,
  listMyOrganizations,
} from "@/services/organizations";
import {
  createProject,
  getProjectById,
  listPublicProjects,
  updateProject,
} from "@/services/projects";
import { upsertSponsorProfile } from "@/services/sponsors";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/shien_friends_test";

const testPool = new Pool({ connectionString: TEST_DATABASE_URL });
const testDb = drizzle(testPool, { schema });

const RUN_TAG = `qa-int-${Date.now()}`;
const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];

async function expectAppError(
  promise: Promise<unknown>,
  code: AppError["code"],
  status: number,
): Promise<void> {
  try {
    await promise;
    expect.unreachable(`Expected AppError(${code}, ${status})`);
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    const appError = error as AppError;
    expect(appError.code).toBe(code);
    expect(appError.status).toBe(status);
  }
}

describe("SPEC-001-mvp Integration Suite (test DB)", () => {
  let ngoAdmin1: SessionActor;
  let ngoAdmin2: SessionActor;
  let sponsor1: SessionActor;
  let donor1: SessionActor;
  let donor2: SessionActor;
  let org1Id: string;
  let publishedProjectId: string;
  let speakerNeedId: string;
  let venueNeedId: string;
  let moneyNeedId: string;
  let speakerContribId: string;
  let venueContribId: string;
  let moneyContribId: string;

  beforeAll(async () => {
    const [uNgo1, uNgo2, uSponsor1, uDonor1, uDonor2] = await Promise.all([
      registerUser(
        {
          email: `ngo1-${RUN_TAG}@example.org`,
          password: "Password123!",
          name: "QA NGO Admin 1",
          role: "NGO_ADMIN",
        },
        testDb,
      ),
      registerUser(
        {
          email: `ngo2-${RUN_TAG}@example.org`,
          password: "Password123!",
          name: "QA NGO Admin 2",
          role: "NGO_ADMIN",
        },
        testDb,
      ),
      registerUser(
        {
          email: `sponsor1-${RUN_TAG}@example.com`,
          password: "Password123!",
          name: "QA Sponsor 1",
          role: "SPONSOR",
        },
        testDb,
      ),
      registerUser(
        {
          email: `donor1-${RUN_TAG}@example.com`,
          password: "Password123!",
          name: "QA Donor 1",
          role: "DONOR",
        },
        testDb,
      ),
      registerUser(
        {
          email: `donor2-${RUN_TAG}@example.com`,
          password: "Password123!",
          name: "QA Donor 2",
          role: "DONOR",
        },
        testDb,
      ),
    ]);

    createdUserIds.push(uNgo1.id, uNgo2.id, uSponsor1.id, uDonor1.id, uDonor2.id);

    ngoAdmin1 = {
      userId: uNgo1.id,
      email: uNgo1.email,
      name: uNgo1.name,
      role: uNgo1.role,
    };
    ngoAdmin2 = {
      userId: uNgo2.id,
      email: uNgo2.email,
      name: uNgo2.name,
      role: uNgo2.role,
    };
    sponsor1 = {
      userId: uSponsor1.id,
      email: uSponsor1.email,
      name: uSponsor1.name,
      role: uSponsor1.role,
    };
    donor1 = {
      userId: uDonor1.id,
      email: uDonor1.email,
      name: uDonor1.name,
      role: uDonor1.role,
    };
    donor2 = {
      userId: uDonor2.id,
      email: uDonor2.email,
      name: uDonor2.name,
      role: uDonor2.role,
    };

    await upsertSponsorProfile(
      sponsor1.userId,
      {
        companyName: "QA Sponsor Tech",
        website: "https://qasponsor.example.com",
        description: "Supporting community tech events",
      },
      testDb,
    );

    const org1 = await createOrganization(
      ngoAdmin1.userId,
      {
        name: "QA Civic NGO",
        slug: `qa-civic-ngo-${RUN_TAG}`,
        description: "Community tech NGO",
        contactEmail: "contact@qacivic.org",
      },
      testDb,
    );
    org1Id = org1.id;
    createdOrgIds.push(org1.id);
  });

  afterAll(async () => {
    for (const orgId of createdOrgIds) {
      await testDb.delete(organizations).where(eq(organizations.id, orgId));
    }
    for (const userId of createdUserIds) {
      await testDb.delete(users).where(eq(users.id, userId));
    }
    await testPool.end();
  });

  it("(1) NGO publishes a project with SPEAKER, VENUE, and MONEY needs", async () => {
    const project = await createProject(
      ngoAdmin1.userId,
      {
        organizationId: org1Id,
        type: "EVENT",
        status: "PUBLISHED",
        title: `DevFest Civic Summit ${RUN_TAG}`,
        description: "Annual community conference for open civic tech.",
        location: "Mexico City, MX",
        startsAt: "2026-12-20T09:00:00Z",
        endsAt: "2026-12-20T18:00:00Z",
        needs: [
          {
            type: "SPEAKER",
            description: "Keynote & workshop speakers",
            targetQuantity: 2,
          },
          {
            type: "VENUE",
            description: "Main auditorium for 200 attendees",
            targetQuantity: 1,
          },
          {
            type: "MONEY",
            description: "Catering and AV budget",
            targetAmountCents: 250000,
            currency: "USD",
          },
        ],
      },
      testDb,
    );

    publishedProjectId = project.id;
    speakerNeedId = project.needs.find((n) => n.type === "SPEAKER")!.id;
    venueNeedId = project.needs.find((n) => n.type === "VENUE")!.id;
    moneyNeedId = project.needs.find((n) => n.type === "MONEY")!.id;

    expect(project.status).toBe("PUBLISHED");
    expect(project.needs).toHaveLength(3);

    const feed = await listPublicProjects(
      { q: RUN_TAG, type: "EVENT", page: 1, limit: 10 },
      testDb,
    );
    expect(feed.items.some((p) => p.id === publishedProjectId)).toBe(true);

    const detail = await getProjectById(publishedProjectId, null, testDb);
    expect(detail.needs.every((n) => n.progress.percentCovered === 0)).toBe(true);
    expect(detail.needs.every((n) => n.progress.committed === 0)).toBe(true);
  });

  it("(2) sponsor offers SPEAKER and VENUE contributions", async () => {
    const speakerOffer = await createContribution(
      sponsor1.userId,
      publishedProjectId,
      {
        needId: speakerNeedId,
        type: "SPEAKER",
        quantity: 1,
        notes: "Principal engineer keynote talk",
      },
      testDb,
    );
    const venueOffer = await createContribution(
      sponsor1.userId,
      publishedProjectId,
      {
        needId: venueNeedId,
        type: "VENUE",
        quantity: 1,
        notes: "HQ auditorium available all day",
      },
      testDb,
    );

    speakerContribId = speakerOffer.id;
    venueContribId = venueOffer.id;

    expect(speakerOffer.status).toBe("OFFERED");
    expect(speakerOffer.type).toBe("SPEAKER");
    expect(venueOffer.status).toBe("OFFERED");
    expect(venueOffer.type).toBe("VENUE");

    const mine = await listMyContributions(sponsor1.userId, {}, testDb);
    expect(mine.map((c) => c.id)).toContain(speakerContribId);
    expect(mine.map((c) => c.id)).toContain(venueContribId);
  });

  it("(3) donor offers a MONEY pledge without exposing contact details to public or other donors", async () => {
    const moneyOffer = await createContribution(
      donor1.userId,
      publishedProjectId,
      {
        needId: moneyNeedId,
        type: "MONEY",
        amountCents: 100000,
        currency: "USD",
        notes: "Pledge toward lunch catering",
      },
      testDb,
    );

    moneyContribId = moneyOffer.id;
    expect(moneyOffer.status).toBe("OFFERED");
    expect(moneyOffer.amountCents).toBe(100000);
    expect(moneyOffer.currency).toBe("USD");

    // Privacy: public detail & feed never leak donor email
    const publicDetail = await getProjectById(publishedProjectId, null, testDb);
    expect(JSON.stringify(publicDetail)).not.toContain(donor1.email);

    // Privacy: another donor cannot see donor1's pledge
    const donor2Mine = await listMyContributions(donor2.userId, {}, testDb);
    expect(donor2Mine).toEqual([]);

    // Owning NGO_ADMIN CAN see donor1's contact email
    const ngoList = await listProjectContributions(
      ngoAdmin1.userId,
      publishedProjectId,
      {},
      testDb,
    );
    const foundMoney = ngoList.find((c) => c.id === moneyContribId);
    expect(foundMoney?.contributor.email).toBe(donor1.email);
  });

  it("(4) NGO accepts and marks SPEAKER, VENUE, and MONEY contributions FULFILLED", async () => {
    for (const id of [speakerContribId, venueContribId, moneyContribId]) {
      const accepted = await transitionContributionStatus(
        ngoAdmin1,
        id,
        "ACCEPTED",
        testDb,
      );
      expect(accepted.status).toBe("ACCEPTED");
    }

    const afterAccept = await getProjectById(publishedProjectId, null, testDb);
    const venueAfterAccept = afterAccept.needs.find((n) => n.id === venueNeedId)!;
    const moneyAfterAccept = afterAccept.needs.find((n) => n.id === moneyNeedId)!;
    expect(venueAfterAccept.progress.isCovered).toBe(true);
    expect(venueAfterAccept.progress.remaining).toBe(0);
    expect(moneyAfterAccept.progress.committed).toBe(100000);
    expect(moneyAfterAccept.progress.fulfilled).toBe(0);

    for (const id of [speakerContribId, venueContribId, moneyContribId]) {
      const fulfilled = await transitionContributionStatus(
        ngoAdmin1,
        id,
        "FULFILLED",
        testDb,
      );
      expect(fulfilled.status).toBe("FULFILLED");
    }

    const afterFulfill = await getProjectById(publishedProjectId, null, testDb);
    const speakerFinal = afterFulfill.needs.find((n) => n.id === speakerNeedId)!;
    const moneyFinal = afterFulfill.needs.find((n) => n.id === moneyNeedId)!;
    expect(speakerFinal.progress).toMatchObject({
      target: 2,
      committed: 1,
      fulfilled: 1,
      remaining: 1,
      percentCovered: 50,
      isCovered: false,
    });
    expect(moneyFinal.progress).toMatchObject({
      target: 250000,
      committed: 100000,
      fulfilled: 100000,
      remaining: 150000,
      percentCovered: 40,
      isCovered: false,
    });
    expect(afterFulfill.contributionCounts.FULFILLED).toBe(3);
  });

  it("(5) unauthorized attempts (wrong role, another NGO's project, non-owner) return 403", async () => {
    // Another NGO_ADMIN cannot mutate or read contributions on org1's project
    await expectAppError(
      createProject(
        ngoAdmin2.userId,
        {
          organizationId: org1Id,
          type: "PROJECT",
          status: "PUBLISHED",
          title: "Hijack Project",
          description: "Not my org",
          location: "Remote",
          needs: [],
        },
        testDb,
      ),
      "FORBIDDEN",
      403,
    );

    await expectAppError(
      updateProject(
        ngoAdmin2.userId,
        publishedProjectId,
        { title: "Hijacked" },
        testDb,
      ),
      "FORBIDDEN",
      403,
    );

    await expectAppError(
      createNeed(
        ngoAdmin2.userId,
        publishedProjectId,
        { type: "SWAG", description: "Unauthorized need", targetQuantity: 5 },
        testDb,
      ),
      "FORBIDDEN",
      403,
    );

    await expectAppError(
      deleteNeed(ngoAdmin2.userId, publishedProjectId, speakerNeedId, testDb),
      "FORBIDDEN",
      403,
    );

    await expectAppError(
      listProjectContributions(ngoAdmin2.userId, publishedProjectId, {}, testDb),
      "FORBIDDEN",
      403,
    );

    // Create a fresh OFFERED contribution to test transition authorization
    const freshOffer = await createContribution(
      donor1.userId,
      publishedProjectId,
      {
        needId: speakerNeedId,
        type: "SPEAKER",
        quantity: 1,
        notes: "Second speaker offer",
      },
      testDb,
    );

    // Another NGO cannot accept/reject
    await expectAppError(
      transitionContributionStatus(ngoAdmin2, freshOffer.id, "ACCEPTED", testDb),
      "FORBIDDEN",
      403,
    );

    // Donor1 cannot accept their own offer
    await expectAppError(
      transitionContributionStatus(donor1, freshOffer.id, "ACCEPTED", testDb),
      "FORBIDDEN",
      403,
    );

    // Donor2 cannot cancel Donor1's offer
    await expectAppError(
      transitionContributionStatus(donor2, freshOffer.id, "CANCELLED", testDb),
      "FORBIDDEN",
      403,
    );

    // Owning NGO cannot cancel a contributor's offer
    await expectAppError(
      transitionContributionStatus(ngoAdmin1, freshOffer.id, "CANCELLED", testDb),
      "FORBIDDEN",
      403,
    );

    // User with no role gets 403
    await expectAppError(
      transitionContributionStatus(
        { ...ngoAdmin1, role: null },
        freshOffer.id,
        "ACCEPTED",
        testDb,
      ),
      "FORBIDDEN",
      403,
    );
  });

  it("(6) invalid transitions and capacity violations return 409", async () => {
    // FULFILLED -> CANCELLED / ACCEPTED / REJECTED => 409 INVALID_TRANSITION
    for (const target of ["CANCELLED", "ACCEPTED", "REJECTED", "OFFERED"] as const) {
      await expectAppError(
        transitionContributionStatus(ngoAdmin1, moneyContribId, target, testDb),
        "INVALID_TRANSITION",
        409,
      );
    }

    // Create offer -> test OFFERED -> FULFILLED (409) -> REJECTED -> ACCEPTED (409)
    const offerToReject = await createContribution(
      donor2.userId,
      publishedProjectId,
      {
        needId: moneyNeedId,
        type: "MONEY",
        amountCents: 10000,
        currency: "USD",
        notes: "Offer to reject",
      },
      testDb,
    );

    await expectAppError(
      transitionContributionStatus(
        ngoAdmin1,
        offerToReject.id,
        "FULFILLED",
        testDb,
      ),
      "INVALID_TRANSITION",
      409,
    );

    await expectAppError(
      transitionContributionStatus(
        ngoAdmin1,
        offerToReject.id,
        "OFFERED",
        testDb,
      ),
      "INVALID_TRANSITION",
      409,
    );

    const rejected = await transitionContributionStatus(
      ngoAdmin1,
      offerToReject.id,
      "REJECTED",
      testDb,
    );
    expect(rejected.status).toBe("REJECTED");

    await expectAppError(
      transitionContributionStatus(
        ngoAdmin1,
        offerToReject.id,
        "ACCEPTED",
        testDb,
      ),
      "INVALID_TRANSITION",
      409,
    );

    // Create offer -> donor cancels -> NGO cannot accept (409)
    const offerToCancel = await createContribution(
      donor2.userId,
      publishedProjectId,
      {
        needId: moneyNeedId,
        type: "MONEY",
        amountCents: 10000,
        currency: "USD",
        notes: "Offer to cancel",
      },
      testDb,
    );

    const cancelled = await transitionContributionStatus(
      donor2,
      offerToCancel.id,
      "CANCELLED",
      testDb,
    );
    expect(cancelled.status).toBe("CANCELLED");

    await expectAppError(
      transitionContributionStatus(
        ngoAdmin1,
        offerToCancel.id,
        "ACCEPTED",
        testDb,
      ),
      "INVALID_TRANSITION",
      409,
    );

    // Donation larger than remaining (150000 remaining) -> 409 EXCEEDS_REMAINING
    await expectAppError(
      createContribution(
        donor2.userId,
        publishedProjectId,
        {
          needId: moneyNeedId,
          type: "MONEY",
          amountCents: 200000,
          currency: "USD",
          notes: "Too big",
        },
        testDb,
      ),
      "EXCEEDS_REMAINING",
      409,
    );

    // Need already covered (VENUE has 0 remaining) -> 409 NEED_ALREADY_COVERED
    await expectAppError(
      createContribution(
        sponsor1.userId,
        publishedProjectId,
        {
          needId: venueNeedId,
          type: "VENUE",
          quantity: 1,
          notes: "Already covered",
        },
        testDb,
      ),
      "NEED_ALREADY_COVERED",
      409,
    );
  });

  it("(7) empty states from SPEC-001-mvp", async () => {
    // Empty feed / zero filter matches
    const emptyFeed = await listPublicProjects(
      { q: `nonexistent-query-${RUN_TAG}-zzz`, page: 1, limit: 20 },
      testDb,
    );
    expect(emptyFeed.items).toEqual([]);
    expect(emptyFeed.total).toBe(0);

    // New NGO with no organizations
    expect(await listMyOrganizations(ngoAdmin2.userId, testDb)).toEqual([]);

    // Project with no needs still allows general contribution (needId: null)
    const zeroNeedProject = await createProject(
      ngoAdmin1.userId,
      {
        organizationId: org1Id,
        type: "PROJECT",
        status: "PUBLISHED",
        title: `No-Needs Project ${RUN_TAG}`,
        description: "Open to general support",
        location: "Remote",
        needs: [],
      },
      testDb,
    );
    expect(zeroNeedProject.needs).toEqual([]);
    expect(
      await listProjectContributions(
        ngoAdmin1.userId,
        zeroNeedProject.id,
        {},
        testDb,
      ),
    ).toEqual([]);

    const generalOffer = await createContribution(
      sponsor1.userId,
      zeroNeedProject.id,
      {
        needId: null,
        type: "IN_KIND",
        quantity: 5,
        notes: "General equipment donation",
      },
      testDb,
    );
    expect(generalOffer.needId).toBeNull();

    // New contributor with zero contributions
    const freshDonor = await registerUser(
      {
        email: `empty-donor-${RUN_TAG}@example.com`,
        password: "Password123!",
        name: "Empty Donor",
        role: "DONOR",
      },
      testDb,
    );
    createdUserIds.push(freshDonor.id);
    expect(await listMyContributions(freshDonor.id, {}, testDb)).toEqual([]);
  });
});
