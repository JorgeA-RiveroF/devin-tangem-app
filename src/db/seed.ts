import { db, pool } from "./index";
import {
  contributions,
  needs,
  organizationMembers,
  organizations,
  projects,
  sponsorProfiles,
  users,
} from "./schema";
import { hashPassword } from "../lib/password";

export const SEED_IDS = {
  users: {
    ngoAdmin1: "10000000-0000-4000-8000-000000000001",
    ngoAdmin2: "10000000-0000-4000-8000-000000000002",
    sponsor1: "10000000-0000-4000-8000-000000000003",
    sponsor2: "10000000-0000-4000-8000-000000000004",
    donor1: "10000000-0000-4000-8000-000000000005",
    donor2: "10000000-0000-4000-8000-000000000006",
  },
  organizations: {
    codeForGood: "20000000-0000-4000-8000-000000000001",
    greenEarth: "20000000-0000-4000-8000-000000000002",
  },
  projects: {
    hackathon: "30000000-0000-4000-8000-000000000001",
    bootcamp: "30000000-0000-4000-8000-000000000002",
    reforestation: "30000000-0000-4000-8000-000000000003",
  },
  needs: {
    hackathonMoney: "40000000-0000-4000-8000-000000000001",
    hackathonSwag: "40000000-0000-4000-8000-000000000002",
    hackathonVenue: "40000000-0000-4000-8000-000000000003",
    bootcampClasses: "40000000-0000-4000-8000-000000000004",
    bootcampSpeakers: "40000000-0000-4000-8000-000000000005",
    reforestationMoney: "40000000-0000-4000-8000-000000000006",
    reforestationInKind: "40000000-0000-4000-8000-000000000007",
  },
  contributions: {
    fulfilledMoney: "50000000-0000-4000-8000-000000000001",
    acceptedSwag: "50000000-0000-4000-8000-000000000002",
    offeredMoney: "50000000-0000-4000-8000-000000000003",
    rejectedSpeaker: "50000000-0000-4000-8000-000000000004",
    cancelledInKind: "50000000-0000-4000-8000-000000000005",
    offeredGeneral: "50000000-0000-4000-8000-000000000006",
  },
} as const;

export const SEED_PASSWORD = "Password123!";

export async function seed(): Promise<void> {
  const passwordHash = await hashPassword(SEED_PASSWORD);

  // 2 NGO admins, 2 sponsors, 2 individual donors
  await db
    .insert(users)
    .values([
      {
        id: SEED_IDS.users.ngoAdmin1,
        email: "admin@codeforgood.org",
        passwordHash,
        name: "Elena Morales",
        role: "NGO_ADMIN",
      },
      {
        id: SEED_IDS.users.ngoAdmin2,
        email: "admin@greenearth.org",
        passwordHash,
        name: "Carlos Vega",
        role: "NGO_ADMIN",
      },
      {
        id: SEED_IDS.users.sponsor1,
        email: "sponsor@acmetech.com",
        passwordHash,
        name: "Sofia Park",
        role: "SPONSOR",
      },
      {
        id: SEED_IDS.users.sponsor2,
        email: "sponsor@cloudnova.io",
        passwordHash,
        name: "David Kim",
        role: "SPONSOR",
      },
      {
        id: SEED_IDS.users.donor1,
        email: "donor@example.com",
        passwordHash,
        name: "Alex Rivera",
        role: "DONOR",
      },
      {
        id: SEED_IDS.users.donor2,
        email: "donor2@example.com",
        passwordHash,
        name: "Maya Chen",
        role: "DONOR",
      },
    ])
    .onConflictDoNothing();

  // 2 NGOs
  await db
    .insert(organizations)
    .values([
      {
        id: SEED_IDS.organizations.codeForGood,
        name: "Code For Good",
        slug: "code-for-good",
        description:
          "Community-driven NGO empowering youth through coding events and workshops.",
        contactEmail: "contact@codeforgood.org",
        website: "https://codeforgood.org",
      },
      {
        id: SEED_IDS.organizations.greenEarth,
        name: "Green Earth Community",
        slug: "green-earth",
        description:
          "Local environmental collective focused on urban reforestation and climate education.",
        contactEmail: "hello@greenearth.org",
        website: "https://greenearth.org",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(organizationMembers)
    .values([
      {
        organizationId: SEED_IDS.organizations.codeForGood,
        userId: SEED_IDS.users.ngoAdmin1,
        memberRole: "OWNER",
      },
      {
        organizationId: SEED_IDS.organizations.greenEarth,
        userId: SEED_IDS.users.ngoAdmin2,
        memberRole: "OWNER",
      },
    ])
    .onConflictDoNothing();

  // 2 Sponsor profiles
  await db
    .insert(sponsorProfiles)
    .values([
      {
        userId: SEED_IDS.users.sponsor1,
        companyName: "Acme Tech Corp",
        website: "https://acmetech.com",
        description: "Developer tools company supporting STEM communities.",
      },
      {
        userId: SEED_IDS.users.sponsor2,
        companyName: "CloudNova Inc",
        website: "https://cloudnova.io",
        description: "Cloud infrastructure provider sponsoring local hackathons.",
      },
    ])
    .onConflictDoNothing();

  // 3 Projects
  await db
    .insert(projects)
    .values([
      {
        id: SEED_IDS.projects.hackathon,
        organizationId: SEED_IDS.organizations.codeForGood,
        type: "EVENT",
        status: "PUBLISHED",
        title: "Annual Youth Hackathon 2026",
        description:
          "A 48-hour hackathon bringing together 150 students to build civic-tech prototypes.",
        location: "Mexico City, MX",
        startsAt: new Date("2026-11-14T09:00:00Z"),
        endsAt: new Date("2026-11-15T18:00:00Z"),
      },
      {
        id: SEED_IDS.projects.bootcamp,
        organizationId: SEED_IDS.organizations.codeForGood,
        type: "PROJECT",
        status: "PUBLISHED",
        title: "Community Coding Bootcamp",
        description:
          "Six-week introductory web development program for underserved neighborhoods.",
        location: "Guadalajara, MX",
        startsAt: new Date("2026-10-01T10:00:00Z"),
        endsAt: new Date("2026-11-12T18:00:00Z"),
      },
      {
        id: SEED_IDS.projects.reforestation,
        organizationId: SEED_IDS.organizations.greenEarth,
        type: "PROJECT",
        status: "PUBLISHED",
        title: "Urban Reforestation Drive",
        description:
          "Planting 500 native trees across city parks with neighborhood volunteers.",
        location: "Monterrey, MX",
        startsAt: new Date("2026-10-18T08:00:00Z"),
        endsAt: new Date("2026-10-18T15:00:00Z"),
      },
    ])
    .onConflictDoNothing();

  // Needs across the 3 projects
  await db
    .insert(needs)
    .values([
      {
        id: SEED_IDS.needs.hackathonMoney,
        projectId: SEED_IDS.projects.hackathon,
        type: "MONEY",
        description: "Catering, prizes, and internet connectivity budget",
        targetAmountCents: 500000,
        currency: "USD",
      },
      {
        id: SEED_IDS.needs.hackathonSwag,
        projectId: SEED_IDS.projects.hackathon,
        type: "SWAG",
        description: "T-shirts, stickers, and notebooks for participants",
        targetQuantity: 100,
      },
      {
        id: SEED_IDS.needs.hackathonVenue,
        projectId: SEED_IDS.projects.hackathon,
        type: "VENUE",
        description: "Auditorium and breakout rooms for 150 attendees",
        targetQuantity: 1,
      },
      {
        id: SEED_IDS.needs.bootcampClasses,
        projectId: SEED_IDS.projects.bootcamp,
        type: "CLASSES_TUTORING",
        description: "Volunteer tutoring sessions on TypeScript and Git",
        targetQuantity: 12,
      },
      {
        id: SEED_IDS.needs.bootcampSpeakers,
        projectId: SEED_IDS.projects.bootcamp,
        type: "SPEAKER",
        description: "Industry guest speakers for career Q&A panels",
        targetQuantity: 4,
      },
      {
        id: SEED_IDS.needs.reforestationMoney,
        projectId: SEED_IDS.projects.reforestation,
        type: "MONEY",
        description: "Saplings, mulch, and watering equipment fund",
        targetAmountCents: 200000,
        currency: "USD",
      },
      {
        id: SEED_IDS.needs.reforestationInKind,
        projectId: SEED_IDS.projects.reforestation,
        type: "IN_KIND",
        description: "Gardening gloves and hand shovels",
        targetQuantity: 50,
      },
    ])
    .onConflictDoNothing();

  // Contributions across all 5 states (FULFILLED, ACCEPTED, OFFERED, REJECTED, CANCELLED)
  await db
    .insert(contributions)
    .values([
      {
        id: SEED_IDS.contributions.fulfilledMoney,
        projectId: SEED_IDS.projects.hackathon,
        needId: SEED_IDS.needs.hackathonMoney,
        contributorId: SEED_IDS.users.sponsor1,
        type: "MONEY",
        status: "FULFILLED",
        amountCents: 150000,
        currency: "USD",
        notes: "Gold sponsor pledge for hackathon catering.",
      },
      {
        id: SEED_IDS.contributions.acceptedSwag,
        projectId: SEED_IDS.projects.hackathon,
        needId: SEED_IDS.needs.hackathonSwag,
        contributorId: SEED_IDS.users.sponsor2,
        type: "SWAG",
        status: "ACCEPTED",
        quantity: 40,
        notes: "40 branded hoodie & sticker packs.",
      },
      {
        id: SEED_IDS.contributions.offeredMoney,
        projectId: SEED_IDS.projects.hackathon,
        needId: SEED_IDS.needs.hackathonMoney,
        contributorId: SEED_IDS.users.donor1,
        type: "MONEY",
        status: "OFFERED",
        amountCents: 50000,
        currency: "USD",
        notes: "Individual pledge to support student meals.",
      },
      {
        id: SEED_IDS.contributions.rejectedSpeaker,
        projectId: SEED_IDS.projects.bootcamp,
        needId: SEED_IDS.needs.bootcampSpeakers,
        contributorId: SEED_IDS.users.donor2,
        type: "SPEAKER",
        status: "REJECTED",
        quantity: 1,
        notes: "Schedule conflicted with final week.",
      },
      {
        id: SEED_IDS.contributions.cancelledInKind,
        projectId: SEED_IDS.projects.reforestation,
        needId: SEED_IDS.needs.reforestationInKind,
        contributorId: SEED_IDS.users.sponsor1,
        type: "IN_KIND",
        status: "CANCELLED",
        quantity: 10,
        notes: "Withdrawn due to shipping delay.",
      },
      {
        id: SEED_IDS.contributions.offeredGeneral,
        projectId: SEED_IDS.projects.bootcamp,
        needId: null,
        contributorId: SEED_IDS.users.sponsor2,
        type: "CLASSES_TUTORING",
        status: "OFFERED",
        quantity: 2,
        notes: "General project offer for two extra cloud workshops.",
      },
    ])
    .onConflictDoNothing();
}

const isDirectRun =
  process.argv[1]?.endsWith("seed.ts") || process.argv[1]?.endsWith("seed.js");

if (isDirectRun) {
  seed()
    .then(() => {
      console.log("Seed completed successfully.");
    })
    .catch((error: unknown) => {
      console.error("Seed failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}
