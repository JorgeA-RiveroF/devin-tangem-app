import { sql } from "drizzle-orm";
import {
  char,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "NGO_ADMIN",
  "SPONSOR",
  "DONOR",
]);

export const orgMemberRoleEnum = pgEnum("org_member_role", ["OWNER", "ADMIN"]);

export const projectTypeEnum = pgEnum("project_type", ["EVENT", "PROJECT"]);

export const projectStatusEnum = pgEnum("project_status", [
  "DRAFT",
  "PUBLISHED",
  "CLOSED",
]);

export const contributionTypeEnum = pgEnum("contribution_type", [
  "MONEY",
  "SWAG",
  "SPEAKER",
  "IN_KIND",
  "VENUE",
  "CLASSES_TUTORING",
]);

export const contributionStatusEnum = pgEnum("contribution_status", [
  "OFFERED",
  "ACCEPTED",
  "REJECTED",
  "CANCELLED",
  "FULFILLED",
]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    role: userRoleEnum("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("users_email_idx").on(table.email)],
);

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description").default("").notNull(),
    contactEmail: text("contact_email").notNull(),
    website: text("website"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("organizations_slug_idx").on(table.slug)],
);

export const organizationMembers = pgTable(
  "organization_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    memberRole: orgMemberRoleEnum("member_role").default("ADMIN").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("org_members_org_user_idx").on(
      table.organizationId,
      table.userId,
    ),
    index("org_members_org_idx").on(table.organizationId),
    index("org_members_user_idx").on(table.userId),
  ],
);

export const sponsorProfiles = pgTable(
  "sponsor_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    companyName: text("company_name").notNull(),
    website: text("website"),
    description: text("description").default("").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("sponsor_profiles_user_idx").on(table.userId)],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    type: projectTypeEnum("type").notNull(),
    status: projectStatusEnum("status").default("PUBLISHED").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    location: text("location").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("projects_org_idx").on(table.organizationId),
    index("projects_status_type_idx").on(table.status, table.type),
    index("projects_created_at_idx").on(table.createdAt.desc()),
  ],
);

export const needs = pgTable(
  "needs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    type: contributionTypeEnum("type").notNull(),
    description: text("description").notNull(),
    targetQuantity: integer("target_quantity"),
    targetAmountCents: integer("target_amount_cents"),
    currency: char("currency", { length: 3 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("needs_project_idx").on(table.projectId),
    index("needs_type_idx").on(table.type),
    check(
      "needs_target_quantity_positive",
      sql`${table.targetQuantity} IS NULL OR ${table.targetQuantity} > 0`,
    ),
    check(
      "needs_target_amount_positive",
      sql`${table.targetAmountCents} IS NULL OR ${table.targetAmountCents} > 0`,
    ),
  ],
);

export const contributions = pgTable(
  "contributions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    needId: uuid("need_id").references(() => needs.id, {
      onDelete: "set null",
    }),
    contributorId: uuid("contributor_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: contributionTypeEnum("type").notNull(),
    status: contributionStatusEnum("status").default("OFFERED").notNull(),
    quantity: integer("quantity"),
    amountCents: integer("amount_cents"),
    currency: char("currency", { length: 3 }),
    notes: text("notes").default("").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("contributions_project_status_idx").on(table.projectId, table.status),
    index("contributions_need_status_idx").on(table.needId, table.status),
    index("contributions_contributor_idx").on(table.contributorId),
    check(
      "contributions_quantity_positive",
      sql`${table.quantity} IS NULL OR ${table.quantity} > 0`,
    ),
    check(
      "contributions_amount_positive",
      sql`${table.amountCents} IS NULL OR ${table.amountCents} > 0`,
    ),
  ],
);

export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type OrgMemberRole = (typeof orgMemberRoleEnum.enumValues)[number];
export type ProjectType = (typeof projectTypeEnum.enumValues)[number];
export type ProjectStatus = (typeof projectStatusEnum.enumValues)[number];
export type ContributionType = (typeof contributionTypeEnum.enumValues)[number];
export type ContributionStatus =
  (typeof contributionStatusEnum.enumValues)[number];
