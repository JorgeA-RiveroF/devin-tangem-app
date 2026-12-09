import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, pool } from "@/db";
import { organizations, users } from "@/db/schema";
import { SEED_IDS, SEED_PASSWORD, seed } from "@/db/seed";
import { AppError } from "@/lib/errors";
import { authenticateUser, getMe, registerUser } from "@/services/auth";
import {
  createContribution,
  listMyContributions,
  listProjectContributions,
  transitionContributionStatus,
} from "@/services/contributions";
import { createNeed, deleteNeed } from "@/services/needs";
import {
  assertOrganizationMember,
  createOrganization,
  listMyOrganizations,
} from "@/services/organizations";
import {
  createProject,
  getProjectById,
  listPublicProjects,
  updateProject,
} from "@/services/projects";
import { getSponsorProfile, upsertSponsorProfile } from "@/services/sponsors";

const RUN_TAG = `test-${Date.now()}`;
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

beforeAll(async () => {
  await seed();
});

afterAll(async () => {
  for (const orgId of createdOrgIds) {
    await db.delete(organizations).where(eq(organizations.id, orgId));
  }
  for (const userId of createdUserIds) {
    await db.delete(users).where(eq(users.id, userId));
  }
  await pool.end();
});

describe("Service integration tests (PostgreSQL)", () => {
  describe("auth service", () => {
    it("registers a user, rejects duplicate email, authenticates, and returns /me", async () => {
      const email = `ngo-${RUN_TAG}@example.org`;
      const user = await registerUser({
        email,
        password: "Password123!",
        name: "Test NGO Admin",
        role: "NGO_ADMIN",
      });
      createdUserIds.push(user.id);
      expect(user.email).toBe(email);
      expect(user.role).toBe("NGO_ADMIN");

      await expectAppError(
        registerUser({
          email,
          password: "Password123!",
          name: "Duplicate",
          role: "DONOR",
        }),
        "CONFLICT",
        409,
      );

      const authenticated = await authenticateUser({
        email,
        password: "Password123!",
      });
      expect(authenticated?.id).toBe(user.id);

      const wrongPass = await authenticateUser({
        email,
        password: "WrongPassword!",
      });
      expect(wrongPass).toBeNull();

      const seededAdmin = await authenticateUser({
        email: "admin@codeforgood.org",
        password: SEED_PASSWORD,
      });
      expect(seededAdmin?.id).toBe(SEED_IDS.users.ngoAdmin1);

      const me = await getMe(SEED_IDS.users.ngoAdmin1);
      expect(me.organizations.length).toBeGreaterThanOrEqual(1);
      expect(me.sponsorProfile).toBeNull();
    });
  });

  describe("organizations service", () => {
    it("creates an org with OWNER membership, rejects duplicate slug, and enforces membership", async () => {
      const slug = `org-${RUN_TAG}`;
      const org = await createOrganization(SEED_IDS.users.ngoAdmin1, {
        name: "Test Org",
        slug,
        description: "Integration test NGO",
        contactEmail: "team@testorg.org",
      });
      createdOrgIds.push(org.id);

      await expectAppError(
        createOrganization(SEED_IDS.users.ngoAdmin1, {
          name: "Duplicate Org",
          slug,
          description: "",
          contactEmail: "dup@testorg.org",
        }),
        "CONFLICT",
        409,
      );

      const myOrgs = await listMyOrganizations(SEED_IDS.users.ngoAdmin1);
      expect(myOrgs.some((o) => o.id === org.id && o.memberRole === "OWNER")).toBe(
        true,
      );

      await expectAppError(
        assertOrganizationMember(SEED_IDS.users.ngoAdmin2, org.id),
        "FORBIDDEN",
        403,
      );
    });
  });

  describe("sponsors service", () => {
    it("upserts and retrieves a sponsor profile", async () => {
      const sponsorUser = await registerUser({
        email: `sponsor-${RUN_TAG}@example.com`,
        password: "Password123!",
        name: "Sponsor User",
        role: "SPONSOR",
      });
      createdUserIds.push(sponsorUser.id);

      expect(await getSponsorProfile(sponsorUser.id)).toBeNull();

      const created = await upsertSponsorProfile(sponsorUser.id, {
        companyName: "Initial Co",
        website: "https://initial.example.com",
        description: "First bio",
      });
      expect(created.companyName).toBe("Initial Co");

      const updated = await upsertSponsorProfile(sponsorUser.id, {
        companyName: "Updated Co",
        description: "Second bio",
      });
      expect(updated.id).toBe(created.id);
      expect(updated.companyName).toBe("Updated Co");
      expect(updated.website).toBeNull();
    });
  });

  describe("projects and needs services", () => {
    it("lists published projects with filters, hides DRAFT from non-owners, and manages needs", async () => {
      const feed = await listPublicProjects({
        type: "EVENT",
        page: 1,
        limit: 20,
      });
      expect(feed.items.some((p) => p.id === SEED_IDS.projects.hackathon)).toBe(
        true,
      );
      expect(feed.items.every((p) => p.type === "EVENT")).toBe(true);

      const byNeedType = await listPublicProjects({
        contributionType: "IN_KIND",
        page: 1,
        limit: 20,
      });
      expect(
        byNeedType.items.some((p) => p.id === SEED_IDS.projects.reforestation),
      ).toBe(true);

      const org = await createOrganization(SEED_IDS.users.ngoAdmin1, {
        name: "Draft Test Org",
        slug: `draft-org-${RUN_TAG}`,
        description: "",
        contactEmail: "draft@example.org",
      });
      createdOrgIds.push(org.id);

      // Non-member cannot create project
      await expectAppError(
        createProject(SEED_IDS.users.ngoAdmin2, {
          organizationId: org.id,
          type: "PROJECT",
          status: "DRAFT",
          title: "Unauthorized Project",
          description: "Should fail",
          location: "Remote",
          needs: [],
        }),
        "FORBIDDEN",
        403,
      );

      // Project with no needs in DRAFT state
      const draftProject = await createProject(SEED_IDS.users.ngoAdmin1, {
        organizationId: org.id,
        type: "PROJECT",
        status: "DRAFT",
        title: "Zero-Need Draft Project",
        description: "Starts without needs",
        location: "Remote",
        needs: [],
      });
      expect(draftProject.needs).toEqual([]);

      // Hidden from public
      await expectAppError(
        getProjectById(draftProject.id, null),
        "NOT_FOUND",
        404,
      );

      // Visible to owning NGO_ADMIN
      const ownerView = await getProjectById(draftProject.id, {
        userId: SEED_IDS.users.ngoAdmin1,
        email: "admin@codeforgood.org",
        name: "Elena Morales",
        role: "NGO_ADMIN",
      });
      expect(ownerView.id).toBe(draftProject.id);
      expect(ownerView.needs).toEqual([]);

      // Add & delete need
      const need = await createNeed(SEED_IDS.users.ngoAdmin1, draftProject.id, {
        type: "SWAG",
        description: "Stickers",
        targetQuantity: 25,
      });
      expect(need.progress.remaining).toBe(25);

      await expectAppError(
        deleteNeed(SEED_IDS.users.ngoAdmin2, draftProject.id, need.id),
        "FORBIDDEN",
        403,
      );

      await deleteNeed(SEED_IDS.users.ngoAdmin1, draftProject.id, need.id);

      // Publish project
      const published = await updateProject(
        SEED_IDS.users.ngoAdmin1,
        draftProject.id,
        { status: "PUBLISHED" },
      );
      expect(published.status).toBe("PUBLISHED");

      const publicView = await getProjectById(draftProject.id, null);
      expect(publicView.status).toBe("PUBLISHED");
    });
  });

  describe("contributions service (lifecycle, limits, privacy)", () => {
    it("enforces remaining limits, need covered, privacy, and state transitions", async () => {
      const org = await createOrganization(SEED_IDS.users.ngoAdmin1, {
        name: "Contrib Test Org",
        slug: `contrib-org-${RUN_TAG}`,
        description: "",
        contactEmail: "contrib@example.org",
      });
      createdOrgIds.push(org.id);

      const project = await createProject(SEED_IDS.users.ngoAdmin1, {
        organizationId: org.id,
        type: "PROJECT",
        status: "PUBLISHED",
        title: "Laptop Fund",
        description: "Fundraising for student laptops",
        location: "CDMX",
        needs: [
          {
            type: "MONEY",
            description: "Hardware fund",
            targetAmountCents: 100000,
            currency: "USD",
          },
        ],
      });

      const moneyNeed = project.needs[0]!;

      // Exceeds remaining -> 409 EXCEEDS_REMAINING
      await expectAppError(
        createContribution(SEED_IDS.users.donor1, project.id, {
          needId: moneyNeed.id,
          type: "MONEY",
          amountCents: 150000,
          currency: "USD",
          notes: "Too large",
        }),
        "EXCEEDS_REMAINING",
        409,
      );

      // Type mismatch -> 400 VALIDATION_ERROR
      await expectAppError(
        createContribution(SEED_IDS.users.donor1, project.id, {
          needId: moneyNeed.id,
          type: "SWAG",
          quantity: 5,
          notes: "Wrong type",
        }),
        "VALIDATION_ERROR",
        400,
      );

      // Valid MONEY pledge covering the entire need
      const pledge = await createContribution(SEED_IDS.users.donor1, project.id, {
        needId: moneyNeed.id,
        type: "MONEY",
        amountCents: 100000,
        currency: "USD",
        notes: "Full pledge",
      });
      expect(pledge.status).toBe("OFFERED");

      // General project contribution (needId = null) is always allowed even when needs are small
      const general = await createContribution(
        SEED_IDS.users.sponsor1,
        project.id,
        {
          needId: null,
          type: "SPEAKER",
          quantity: 2,
          notes: "General speaker support",
        },
      );
      expect(general.needId).toBeNull();

      // Privacy: owning NGO_ADMIN sees donor email; non-owner NGO_ADMIN gets 403
      const ngoView = await listProjectContributions(
        SEED_IDS.users.ngoAdmin1,
        project.id,
        {},
      );
      const pledgeEntry = ngoView.find((c) => c.id === pledge.id);
      expect(pledgeEntry?.contributor.email).toBe("donor@example.com");

      await expectAppError(
        listProjectContributions(SEED_IDS.users.ngoAdmin2, project.id, {}),
        "FORBIDDEN",
        403,
      );

      // Privacy: donor2's listMyContributions never includes donor1's pledge
      const donor2List = await listMyContributions(SEED_IDS.users.donor2, {});
      expect(donor2List.some((c) => c.id === pledge.id)).toBe(false);

      // Public project detail never includes donor email
      const publicDetail = await getProjectById(project.id, null);
      expect(JSON.stringify(publicDetail)).not.toContain("donor@example.com");

      // State transition: user with no role -> 403 FORBIDDEN
      await expectAppError(
        transitionContributionStatus(
          {
            userId: SEED_IDS.users.ngoAdmin1,
            email: "admin@codeforgood.org",
            name: "No Role",
            role: null,
          },
          pledge.id,
          "ACCEPTED",
        ),
        "FORBIDDEN",
        403,
      );

      // State transition: OFFERED -> FULFILLED directly -> 409 INVALID_TRANSITION
      await expectAppError(
        transitionContributionStatus(
          {
            userId: SEED_IDS.users.ngoAdmin1,
            email: "admin@codeforgood.org",
            name: "Elena Morales",
            role: "NGO_ADMIN",
          },
          pledge.id,
          "FULFILLED",
        ),
        "INVALID_TRANSITION",
        409,
      );

      // OFFERED -> ACCEPTED by owning NGO_ADMIN
      const accepted = await transitionContributionStatus(
        {
          userId: SEED_IDS.users.ngoAdmin1,
          email: "admin@codeforgood.org",
          name: "Elena Morales",
          role: "NGO_ADMIN",
        },
        pledge.id,
        "ACCEPTED",
      );
      expect(accepted.status).toBe("ACCEPTED");

      // Need is now fully covered -> new offer rejected with 409 NEED_ALREADY_COVERED
      await expectAppError(
        createContribution(SEED_IDS.users.donor2, project.id, {
          needId: moneyNeed.id,
          type: "MONEY",
          amountCents: 1000,
          currency: "USD",
          notes: "Late pledge",
        }),
        "NEED_ALREADY_COVERED",
        409,
      );

      // ACCEPTED -> FULFILLED by owning NGO_ADMIN
      const fulfilled = await transitionContributionStatus(
        {
          userId: SEED_IDS.users.ngoAdmin1,
          email: "admin@codeforgood.org",
          name: "Elena Morales",
          role: "NGO_ADMIN",
        },
        pledge.id,
        "FULFILLED",
      );
      expect(fulfilled.status).toBe("FULFILLED");

      // Contributor cancels their own OFFERED general contribution
      const cancelled = await transitionContributionStatus(
        {
          userId: SEED_IDS.users.sponsor1,
          email: "sponsor@acmetech.com",
          name: "Sofia Park",
          role: "SPONSOR",
        },
        general.id,
        "CANCELLED",
      );
      expect(cancelled.status).toBe("CANCELLED");

      // CANCELLED -> ACCEPTED -> 409 INVALID_TRANSITION
      await expectAppError(
        transitionContributionStatus(
          {
            userId: SEED_IDS.users.ngoAdmin1,
            email: "admin@codeforgood.org",
            name: "Elena Morales",
            role: "NGO_ADMIN",
          },
          general.id,
          "ACCEPTED",
        ),
        "INVALID_TRANSITION",
        409,
      );
    });

    it("serializes concurrent approvals and terminal transitions without overcommitting or overwriting", async () => {
      const org = await createOrganization(SEED_IDS.users.ngoAdmin1, {
        name: "Concurrency Test Org",
        slug: `concurrency-org-${RUN_TAG}`,
        description: "",
        contactEmail: "concurrency@example.org",
      });
      createdOrgIds.push(org.id);

      const project = await createProject(SEED_IDS.users.ngoAdmin1, {
        organizationId: org.id,
        type: "PROJECT",
        status: "PUBLISHED",
        title: "Concurrent Need Project",
        description: "Tests concurrent approvals",
        location: "Remote",
        needs: [
          {
            type: "SWAG",
            description: "Limited hoodies",
            targetQuantity: 10,
          },
        ],
      });

      const swagNeed = project.needs[0]!;

      const offer1 = await createContribution(SEED_IDS.users.sponsor1, project.id, {
        needId: swagNeed.id,
        type: "SWAG",
        quantity: 7,
        notes: "Offer 1",
      });
      const offer2 = await createContribution(SEED_IDS.users.sponsor2, project.id, {
        needId: swagNeed.id,
        type: "SWAG",
        quantity: 7,
        notes: "Offer 2",
      });

      const ngoActor = {
        userId: SEED_IDS.users.ngoAdmin1,
        email: "admin@codeforgood.org",
        name: "Elena Morales",
        role: "NGO_ADMIN" as const,
      };

      const approvalResults = await Promise.allSettled([
        transitionContributionStatus(ngoActor, offer1.id, "ACCEPTED"),
        transitionContributionStatus(ngoActor, offer2.id, "ACCEPTED"),
      ]);

      const succeededApprovals = approvalResults.filter(
        (r) => r.status === "fulfilled",
      );
      const rejectedApprovals = approvalResults.filter(
        (r) => r.status === "rejected",
      );
      expect(succeededApprovals).toHaveLength(1);
      expect(rejectedApprovals).toHaveLength(1);
      expect((rejectedApprovals[0]!.reason as AppError).code).toBe(
        "EXCEEDS_REMAINING",
      );

      // Now race FULFILLED vs CANCELLED on the accepted contribution
      const acceptedOffer = (
        succeededApprovals[0] as PromiseFulfilledResult<
          Awaited<ReturnType<typeof transitionContributionStatus>>
        >
      ).value;
      const contributorActor =
        acceptedOffer.contributorId === SEED_IDS.users.sponsor1
          ? {
              userId: SEED_IDS.users.sponsor1,
              email: "sponsor@acmetech.com",
              name: "Sofia Park",
              role: "SPONSOR" as const,
            }
          : {
              userId: SEED_IDS.users.sponsor2,
              email: "sponsor@cloudnova.io",
              name: "David Kim",
              role: "SPONSOR" as const,
            };

      const terminalRace = await Promise.allSettled([
        transitionContributionStatus(ngoActor, acceptedOffer.id, "FULFILLED"),
        transitionContributionStatus(
          contributorActor,
          acceptedOffer.id,
          "CANCELLED",
        ),
      ]);

      const fulfilledCount = terminalRace.filter(
        (r) => r.status === "fulfilled",
      ).length;
      const rejectedCount = terminalRace.filter(
        (r) => r.status === "rejected",
      ).length;
      expect(fulfilledCount).toBe(1);
      expect(rejectedCount).toBe(1);
      const raceError = (
        terminalRace.find((r) => r.status === "rejected") as PromiseRejectedResult
      ).reason as AppError;
      expect(raceError.code).toBe("INVALID_TRANSITION");
    });
  });
});
