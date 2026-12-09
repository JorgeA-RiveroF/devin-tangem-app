import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
} from "@playwright/test";
import { Pool } from "pg";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/shien_friends_test";
const RUN_TAG = `qa-e2e-${Date.now()}`;
const PASSWORD = "Password123!";

interface AuthenticatedClient {
  ctx: APIRequestContext;
  userId: string;
  email: string;
  role: "NGO_ADMIN" | "SPONSOR" | "DONOR";
}

async function registerAndSignIn(
  baseURL: string,
  params: {
    email: string;
    name: string;
    role: "NGO_ADMIN" | "SPONSOR" | "DONOR";
  },
): Promise<AuthenticatedClient> {
  const ctx = await playwrightRequest.newContext({ baseURL });

  const regRes = await ctx.post("/api/auth/register", {
    data: {
      email: params.email,
      password: PASSWORD,
      name: params.name,
      role: params.role,
    },
  });
  expect(regRes.status()).toBe(201);
  const regJson = (await regRes.json()) as {
    user: { id: string; email: string; role: "NGO_ADMIN" | "SPONSOR" | "DONOR" };
  };

  const csrfRes = await ctx.get("/api/auth/csrf");
  expect(csrfRes.status()).toBe(200);
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };

  const signInRes = await ctx.post("/api/auth/callback/credentials", {
    form: {
      csrfToken,
      email: params.email,
      password: PASSWORD,
    },
    maxRedirects: 0,
  });
  expect([200, 302]).toContain(signInRes.status());

  const meRes = await ctx.get("/api/me");
  expect(meRes.status()).toBe(200);
  const meJson = (await meRes.json()) as {
    user: { id: string; email: string; role: string };
  };
  expect(meJson.user.id).toBe(regJson.user.id);
  expect(meJson.user.role).toBe(params.role);

  return {
    ctx,
    userId: regJson.user.id,
    email: regJson.user.email,
    role: regJson.user.role,
  };
}

test.describe.serial("SPEC-001-mvp E2E Suite (live Next.js server)", () => {
  let anonCtx: APIRequestContext;
  let ngo1: AuthenticatedClient;
  let ngo2: AuthenticatedClient;
  let sponsor: AuthenticatedClient;
  let donor1: AuthenticatedClient;
  let donor2: AuthenticatedClient;

  let org1Id: string;
  let projectId: string;
  let speakerNeedId: string;
  let venueNeedId: string;
  let moneyNeedId: string;

  let speakerContribId: string;
  let venueContribId: string;
  let moneyContribId: string;

  test.beforeAll(async ({ baseURL }) => {
    const resolvedBaseURL = baseURL ?? "http://127.0.0.1:3100";
    anonCtx = await playwrightRequest.newContext({ baseURL: resolvedBaseURL });

    ngo1 = await registerAndSignIn(resolvedBaseURL, {
      email: `e2e-ngo1-${RUN_TAG}@example.org`,
      name: "E2E NGO Admin 1",
      role: "NGO_ADMIN",
    });
    ngo2 = await registerAndSignIn(resolvedBaseURL, {
      email: `e2e-ngo2-${RUN_TAG}@example.org`,
      name: "E2E NGO Admin 2",
      role: "NGO_ADMIN",
    });
    sponsor = await registerAndSignIn(resolvedBaseURL, {
      email: `e2e-sponsor-${RUN_TAG}@example.com`,
      name: "E2E Sponsor",
      role: "SPONSOR",
    });
    donor1 = await registerAndSignIn(resolvedBaseURL, {
      email: `e2e-donor1-${RUN_TAG}@example.com`,
      name: "E2E Donor 1",
      role: "DONOR",
    });
    donor2 = await registerAndSignIn(resolvedBaseURL, {
      email: `e2e-donor2-${RUN_TAG}@example.com`,
      name: "E2E Donor 2",
      role: "DONOR",
    });

    const orgRes = await ngo1.ctx.post("/api/organizations", {
      data: {
        name: "E2E Civic Collective",
        slug: `e2e-civic-${RUN_TAG}`,
        description: "End-to-end test NGO",
        contactEmail: "contact@e2ecivic.org",
      },
    });
    expect(orgRes.status()).toBe(201);
    const orgJson = (await orgRes.json()) as { organization: { id: string } };
    org1Id = orgJson.organization.id;

    const sponsorProfileRes = await sponsor.ctx.put("/api/sponsor-profile", {
      data: {
        companyName: "E2E Sponsor Corp",
        website: "https://e2esponsor.example.com",
        description: "Corporate sponsor",
      },
    });
    expect(sponsorProfileRes.status()).toBe(200);
  });

  test.afterAll(async () => {
    await Promise.all([
      anonCtx?.dispose(),
      ngo1?.ctx.dispose(),
      ngo2?.ctx.dispose(),
      sponsor?.ctx.dispose(),
      donor1?.ctx.dispose(),
      donor2?.ctx.dispose(),
    ]);

    const cleanupPool = new Pool({ connectionString: TEST_DATABASE_URL });
    try {
      if (org1Id) {
        await cleanupPool.query("DELETE FROM organizations WHERE id = $1", [
          org1Id,
        ]);
      }
      const userIds = [
        ngo1?.userId,
        ngo2?.userId,
        sponsor?.userId,
        donor1?.userId,
        donor2?.userId,
      ].filter((id): id is string => Boolean(id));
      if (userIds.length > 0) {
        await cleanupPool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
          userIds,
        ]);
      }
    } finally {
      await cleanupPool.end();
    }
  });

  test("(1) NGO publishes a project with SPEAKER, VENUE, and MONEY needs", async () => {
    const createRes = await ngo1.ctx.post("/api/projects", {
      data: {
        organizationId: org1Id,
        type: "EVENT",
        status: "PUBLISHED",
        title: `E2E Open Tech Day ${RUN_TAG}`,
        description: "Community developer summit",
        location: "Mexico City, MX",
        startsAt: "2026-12-22T09:00:00Z",
        endsAt: "2026-12-22T18:00:00Z",
        needs: [
          {
            type: "SPEAKER",
            description: "Keynote speakers",
            targetQuantity: 2,
          },
          {
            type: "VENUE",
            description: "Main hall",
            targetQuantity: 1,
          },
          {
            type: "MONEY",
            description: "Catering budget",
            targetAmountCents: 200000,
            currency: "USD",
          },
        ],
      },
    });
    expect(createRes.status()).toBe(201);
    const created = (await createRes.json()) as {
      project: {
        id: string;
        status: string;
        needs: Array<{ id: string; type: string; progress: { percentCovered: number } }>;
      };
    };

    projectId = created.project.id;
    speakerNeedId = created.project.needs.find((n) => n.type === "SPEAKER")!.id;
    venueNeedId = created.project.needs.find((n) => n.type === "VENUE")!.id;
    moneyNeedId = created.project.needs.find((n) => n.type === "MONEY")!.id;

    expect(created.project.status).toBe("PUBLISHED");
    expect(created.project.needs).toHaveLength(3);

    // Public feed & detail show project with 0% progress
    const feedRes = await anonCtx.get(`/api/projects?q=${RUN_TAG}&type=EVENT`);
    expect(feedRes.status()).toBe(200);
    const feedJson = (await feedRes.json()) as {
      items: Array<{ id: string }>;
      total: number;
    };
    expect(feedJson.items.some((p) => p.id === projectId)).toBe(true);

    const detailRes = await anonCtx.get(`/api/projects/${projectId}`);
    expect(detailRes.status()).toBe(200);
    const detailJson = (await detailRes.json()) as {
      project: { needs: Array<{ progress: { committed: number; percentCovered: number } }> };
    };
    expect(
      detailJson.project.needs.every(
        (n) => n.progress.committed === 0 && n.progress.percentCovered === 0,
      ),
    ).toBe(true);
  });

  test("(2) sponsor offers SPEAKER and VENUE contributions", async () => {
    const speakerRes = await sponsor.ctx.post(
      `/api/projects/${projectId}/contributions`,
      {
        data: {
          needId: speakerNeedId,
          type: "SPEAKER",
          quantity: 1,
          notes: "Engineering keynote",
        },
      },
    );
    expect(speakerRes.status()).toBe(201);
    const speakerJson = (await speakerRes.json()) as {
      contribution: { id: string; status: string; type: string };
    };
    speakerContribId = speakerJson.contribution.id;
    expect(speakerJson.contribution.status).toBe("OFFERED");

    const venueRes = await sponsor.ctx.post(
      `/api/projects/${projectId}/contributions`,
      {
        data: {
          needId: venueNeedId,
          type: "VENUE",
          quantity: 1,
          notes: "Auditorium space",
        },
      },
    );
    expect(venueRes.status()).toBe(201);
    const venueJson = (await venueRes.json()) as {
      contribution: { id: string; status: string; type: string };
    };
    venueContribId = venueJson.contribution.id;
    expect(venueJson.contribution.status).toBe("OFFERED");

    const mineRes = await sponsor.ctx.get("/api/contributions/mine");
    expect(mineRes.status()).toBe(200);
    const mineJson = (await mineRes.json()) as {
      contributions: Array<{ id: string }>;
    };
    expect(mineJson.contributions.map((c) => c.id)).toContain(speakerContribId);
    expect(mineJson.contributions.map((c) => c.id)).toContain(venueContribId);
  });

  test("(3) donor offers MONEY pledge and contact details stay private", async () => {
    // Rejects payment card fields (money-is-pledge-only)
    const badPaymentRes = await donor1.ctx.post(
      `/api/projects/${projectId}/contributions`,
      {
        data: {
          needId: moneyNeedId,
          type: "MONEY",
          amountCents: 50000,
          currency: "USD",
          cardNumber: "4111111111111111",
        },
      },
    );
    expect(badPaymentRes.status()).toBe(400);
    const badPaymentJson = (await badPaymentRes.json()) as {
      error: { code: string };
    };
    expect(badPaymentJson.error.code).toBe("VALIDATION_ERROR");

    // Valid MONEY pledge
    const moneyRes = await donor1.ctx.post(
      `/api/projects/${projectId}/contributions`,
      {
        data: {
          needId: moneyNeedId,
          type: "MONEY",
          amountCents: 80000,
          currency: "USD",
          notes: "Donation pledge for snacks",
        },
      },
    );
    expect(moneyRes.status()).toBe(201);
    const moneyJson = (await moneyRes.json()) as {
      contribution: { id: string; status: string; amountCents: number; currency: string };
    };
    moneyContribId = moneyJson.contribution.id;
    expect(moneyJson.contribution.status).toBe("OFFERED");
    expect(moneyJson.contribution.amountCents).toBe(80000);
    expect(moneyJson.contribution.currency).toBe("USD");

    // Public detail must NOT expose donor1's email
    const publicDetailText = await (
      await anonCtx.get(`/api/projects/${projectId}`)
    ).text();
    expect(publicDetailText).not.toContain(donor1.email);

    // Donor2 cannot see donor1's pledge
    const donor2MineRes = await donor2.ctx.get("/api/contributions/mine");
    expect(donor2MineRes.status()).toBe(200);
    const donor2MineJson = (await donor2MineRes.json()) as {
      contributions: Array<{ id: string }>;
    };
    expect(donor2MineJson.contributions).toEqual([]);

    // Owning NGO_ADMIN DOES see donor1's email
    const ngoContribsRes = await ngo1.ctx.get(
      `/api/projects/${projectId}/contributions`,
    );
    expect(ngoContribsRes.status()).toBe(200);
    const ngoContribsJson = (await ngoContribsRes.json()) as {
      contributions: Array<{ id: string; contributor: { email: string } }>;
    };
    const foundMoney = ngoContribsJson.contributions.find(
      (c) => c.id === moneyContribId,
    );
    expect(foundMoney?.contributor.email).toBe(donor1.email);
  });

  test("(4) NGO accepts and marks SPEAKER, VENUE, and MONEY contributions FULFILLED", async () => {
    for (const id of [speakerContribId, venueContribId, moneyContribId]) {
      const acceptRes = await ngo1.ctx.patch(
        `/api/contributions/${id}/status`,
        { data: { status: "ACCEPTED" } },
      );
      expect(acceptRes.status()).toBe(200);
      const acceptJson = (await acceptRes.json()) as {
        contribution: { status: string };
      };
      expect(acceptJson.contribution.status).toBe("ACCEPTED");

      const fulfillRes = await ngo1.ctx.patch(
        `/api/contributions/${id}/status`,
        { data: { status: "FULFILLED" } },
      );
      expect(fulfillRes.status()).toBe(200);
      const fulfillJson = (await fulfillRes.json()) as {
        contribution: { status: string };
      };
      expect(fulfillJson.contribution.status).toBe("FULFILLED");
    }

    const detailRes = await anonCtx.get(`/api/projects/${projectId}`);
    expect(detailRes.status()).toBe(200);
    const detailJson = (await detailRes.json()) as {
      project: {
        needs: Array<{
          id: string;
          progress: {
            committed: number;
            fulfilled: number;
            remaining: number;
            percentCovered: number;
            isCovered: boolean;
          };
        }>;
        contributionCounts: Record<string, number>;
      };
    };

    const venue = detailJson.project.needs.find((n) => n.id === venueNeedId)!;
    const money = detailJson.project.needs.find((n) => n.id === moneyNeedId)!;
    const speaker = detailJson.project.needs.find(
      (n) => n.id === speakerNeedId,
    )!;

    expect(venue.progress).toMatchObject({
      committed: 1,
      fulfilled: 1,
      remaining: 0,
      percentCovered: 100,
      isCovered: true,
    });
    expect(money.progress).toMatchObject({
      committed: 80000,
      fulfilled: 80000,
      remaining: 120000,
      percentCovered: 40,
      isCovered: false,
    });
    expect(speaker.progress).toMatchObject({
      committed: 1,
      fulfilled: 1,
      remaining: 1,
      percentCovered: 50,
      isCovered: false,
    });
    expect(detailJson.project.contributionCounts.FULFILLED).toBe(3);
  });

  test("(5) unauthorized attempts (wrong role, another NGO's project) return 403 and unauthenticated returns 401", async () => {
    // Unauthenticated -> 401
    expect((await anonCtx.get("/api/me")).status()).toBe(401);
    expect((await anonCtx.get("/api/contributions/mine")).status()).toBe(401);

    // Wrong role -> 403
    expect(
      (
        await donor1.ctx.post("/api/organizations", {
          data: {
            name: "Nope",
            slug: `nope-${RUN_TAG}`,
            contactEmail: "nope@example.org",
          },
        })
      ).status(),
    ).toBe(403);

    expect(
      (
        await donor1.ctx.post("/api/projects", {
          data: {
            organizationId: org1Id,
            type: "PROJECT",
            title: "Donor Project",
            description: "Not allowed",
            location: "Remote",
          },
        })
      ).status(),
    ).toBe(403);

    expect(
      (
        await donor1.ctx.get(`/api/projects/${projectId}/contributions`)
      ).status(),
    ).toBe(403);

    expect(
      (
        await ngo1.ctx.post(`/api/projects/${projectId}/contributions`, {
          data: {
            needId: moneyNeedId,
            type: "MONEY",
            amountCents: 1000,
            currency: "USD",
          },
        })
      ).status(),
    ).toBe(403);

    expect(
      (
        await ngo1.ctx.put("/api/sponsor-profile", {
          data: { companyName: "Wrong Role Co" },
        })
      ).status(),
    ).toBe(403);

    // Another NGO's project -> 403
    expect(
      (
        await ngo2.ctx.patch(`/api/projects/${projectId}`, {
          data: { title: "Unauthorized Edit" },
        })
      ).status(),
    ).toBe(403);

    expect(
      (
        await ngo2.ctx.post(`/api/projects/${projectId}/needs`, {
          data: { type: "SWAG", description: "Injected", targetQuantity: 5 },
        })
      ).status(),
    ).toBe(403);

    expect(
      (
        await ngo2.ctx.delete(
          `/api/projects/${projectId}/needs/${speakerNeedId}`,
        )
      ).status(),
    ).toBe(403);

    expect(
      (
        await ngo2.ctx.get(`/api/projects/${projectId}/contributions`)
      ).status(),
    ).toBe(403);

    // Fresh offer for transition ownership checks
    const offerRes = await donor1.ctx.post(
      `/api/projects/${projectId}/contributions`,
      {
        data: {
          needId: speakerNeedId,
          type: "SPEAKER",
          quantity: 1,
          notes: "Authz test offer",
        },
      },
    );
    expect(offerRes.status()).toBe(201);
    const {
      contribution: { id: offerId },
    } = (await offerRes.json()) as { contribution: { id: string } };

    // Another NGO cannot accept
    expect(
      (
        await ngo2.ctx.patch(`/api/contributions/${offerId}/status`, {
          data: { status: "ACCEPTED" },
        })
      ).status(),
    ).toBe(403);

    // Donor1 cannot accept own offer
    expect(
      (
        await donor1.ctx.patch(`/api/contributions/${offerId}/status`, {
          data: { status: "ACCEPTED" },
        })
      ).status(),
    ).toBe(403);

    // Donor2 cannot cancel Donor1's offer
    expect(
      (
        await donor2.ctx.patch(`/api/contributions/${offerId}/status`, {
          data: { status: "CANCELLED" },
        })
      ).status(),
    ).toBe(403);

    // Owning NGO cannot cancel contributor's offer
    expect(
      (
        await ngo1.ctx.patch(`/api/contributions/${offerId}/status`, {
          data: { status: "CANCELLED" },
        })
      ).status(),
    ).toBe(403);
  });

  test("(6) invalid transitions and capacity violations return 409", async () => {
    // FULFILLED -> CANCELLED / ACCEPTED / REJECTED / OFFERED => 409 INVALID_TRANSITION
    for (const status of ["CANCELLED", "ACCEPTED", "REJECTED", "OFFERED"]) {
      const res = await ngo1.ctx.patch(
        `/api/contributions/${moneyContribId}/status`,
        { data: { status } },
      );
      expect(res.status()).toBe(409);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code).toBe("INVALID_TRANSITION");
    }

    // Create offer -> OFFERED -> FULFILLED (409) -> REJECTED -> ACCEPTED (409)
    const createRes = await donor2.ctx.post(
      `/api/projects/${projectId}/contributions`,
      {
        data: {
          needId: moneyNeedId,
          type: "MONEY",
          amountCents: 10000,
          currency: "USD",
          notes: "Transition test",
        },
      },
    );
    expect(createRes.status()).toBe(201);
    const {
      contribution: { id: contribId },
    } = (await createRes.json()) as { contribution: { id: string } };

    const skipRes = await ngo1.ctx.patch(
      `/api/contributions/${contribId}/status`,
      { data: { status: "FULFILLED" } },
    );
    expect(skipRes.status()).toBe(409);
    expect(((await skipRes.json()) as { error: { code: string } }).error.code).toBe(
      "INVALID_TRANSITION",
    );

    const backToOfferedRes = await ngo1.ctx.patch(
      `/api/contributions/${contribId}/status`,
      { data: { status: "OFFERED" } },
    );
    expect(backToOfferedRes.status()).toBe(409);
    expect(
      ((await backToOfferedRes.json()) as { error: { code: string } }).error.code,
    ).toBe("INVALID_TRANSITION");

    expect(
      (
        await ngo1.ctx.patch(`/api/contributions/${contribId}/status`, {
          data: { status: "REJECTED" },
        })
      ).status(),
    ).toBe(200);

    const reopenRes = await ngo1.ctx.patch(
      `/api/contributions/${contribId}/status`,
      { data: { status: "ACCEPTED" } },
    );
    expect(reopenRes.status()).toBe(409);
    expect(
      ((await reopenRes.json()) as { error: { code: string } }).error.code,
    ).toBe("INVALID_TRANSITION");

    // Exceeds remaining -> 409 EXCEEDS_REMAINING
    const tooLargeRes = await donor2.ctx.post(
      `/api/projects/${projectId}/contributions`,
      {
        data: {
          needId: moneyNeedId,
          type: "MONEY",
          amountCents: 500000,
          currency: "USD",
        },
      },
    );
    expect(tooLargeRes.status()).toBe(409);
    expect(
      ((await tooLargeRes.json()) as { error: { code: string } }).error.code,
    ).toBe("EXCEEDS_REMAINING");

    // Need already covered (VENUE) -> 409 NEED_ALREADY_COVERED
    const coveredRes = await sponsor.ctx.post(
      `/api/projects/${projectId}/contributions`,
      {
        data: {
          needId: venueNeedId,
          type: "VENUE",
          quantity: 1,
        },
      },
    );
    expect(coveredRes.status()).toBe(409);
    expect(
      ((await coveredRes.json()) as { error: { code: string } }).error.code,
    ).toBe("NEED_ALREADY_COVERED");
  });

  test("(7) empty states from SPEC-001-mvp", async () => {
    // Empty feed / zero filter matches
    const emptyFeedRes = await anonCtx.get(
      `/api/projects?q=no-match-${RUN_TAG}-zzz`,
    );
    expect(emptyFeedRes.status()).toBe(200);
    expect(await emptyFeedRes.json()).toMatchObject({ items: [], total: 0 });

    // NGO with no organizations
    const emptyOrgsRes = await ngo2.ctx.get("/api/organizations/mine");
    expect(emptyOrgsRes.status()).toBe(200);
    expect(await emptyOrgsRes.json()).toEqual({ organizations: [] });

    // Project with no needs still accepts general (needId = null) contribution
    const zeroNeedRes = await ngo1.ctx.post("/api/projects", {
      data: {
        organizationId: org1Id,
        type: "PROJECT",
        status: "PUBLISHED",
        title: `E2E No Needs ${RUN_TAG}`,
        description: "General contributions welcome",
        location: "Remote",
        needs: [],
      },
    });
    expect(zeroNeedRes.status()).toBe(201);
    const {
      project: { id: zeroNeedProjectId, needs: zeroNeeds },
    } = (await zeroNeedRes.json()) as {
      project: { id: string; needs: unknown[] };
    };
    expect(zeroNeeds).toEqual([]);

    const emptyContribsRes = await ngo1.ctx.get(
      `/api/projects/${zeroNeedProjectId}/contributions`,
    );
    expect(emptyContribsRes.status()).toBe(200);
    expect(await emptyContribsRes.json()).toEqual({ contributions: [] });

    const generalRes = await sponsor.ctx.post(
      `/api/projects/${zeroNeedProjectId}/contributions`,
      {
        data: {
          needId: null,
          type: "CLASSES_TUTORING",
          quantity: 3,
          notes: "General workshops",
        },
      },
    );
    expect(generalRes.status()).toBe(201);
    expect(
      ((await generalRes.json()) as { contribution: { needId: string | null } })
        .contribution.needId,
    ).toBeNull();
  });
});
