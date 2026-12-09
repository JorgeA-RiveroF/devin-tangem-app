import type {
  CONTRIBUTION_STATUSES,
  CONTRIBUTION_TYPES,
  CreateContributionInput,
  CreateNeedInput,
  CreateOrganizationInput,
  CreateProjectInput,
  LoginInput,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  RegisterInput,
  TransitionContributionInput,
  UpdateProjectInput,
  UpsertSponsorProfileInput,
  USER_ROLES,
} from "@/lib/schemas";

export type UserRole = (typeof USER_ROLES)[number];
export type ProjectType = (typeof PROJECT_TYPES)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type ContributionType = (typeof CONTRIBUTION_TYPES)[number];
export type ContributionStatus = (typeof CONTRIBUTION_STATUSES)[number];

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
  };
}

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

export interface NeedProgressDto {
  target: number;
  committed: number;
  fulfilled: number;
  remaining: number;
  percentCovered: number;
  isCovered: boolean;
}

export interface NeedDto {
  id: string;
  projectId: string;
  type: ContributionType;
  description: string;
  targetQuantity: number | null;
  targetAmountCents: number | null;
  currency: string | null;
  progress: NeedProgressDto;
}

export interface ProjectOrganizationDto {
  id: string;
  name: string;
  slug: string;
}

export interface ProjectSummaryDto {
  id: string;
  organizationId: string;
  organization: ProjectOrganizationDto;
  type: ProjectType;
  status: ProjectStatus;
  title: string;
  description: string;
  location: string;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  needs: NeedDto[];
}

export interface ProjectDetailDto extends ProjectSummaryDto {
  contributionCounts: Record<ContributionStatus, number>;
}

export interface PaginatedProjectsDto {
  items: ProjectSummaryDto[];
  page: number;
  limit: number;
  total: number;
}

export interface OrganizationDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  contactEmail: string;
  website: string | null;
  createdAt: string;
  memberRole?: "OWNER" | "ADMIN";
}

export interface SponsorProfileDto {
  id: string;
  userId?: string;
  companyName: string;
  website: string | null;
  description: string;
}

export interface MeDto {
  user: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    createdAt: string;
  };
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    memberRole: "OWNER" | "ADMIN";
  }>;
  sponsorProfile: SponsorProfileDto | null;
}

export interface ContributionDto {
  id: string;
  projectId: string;
  needId: string | null;
  contributorId: string;
  type: ContributionType;
  status: ContributionStatus;
  quantity: number | null;
  amountCents: number | null;
  currency: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectContributionForNgoDto extends ContributionDto {
  contributor: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    companyName: string | null;
  };
}

export interface MyContributionDto extends ContributionDto {
  projectTitle: string;
  needDescription: string | null;
}

async function requestJson<T>(
  input: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    credentials: "include",
  });

  if (!response.ok) {
    let code = "INTERNAL_ERROR";
    let message = `Request failed (${response.status})`;
    try {
      const parsed = (await response.json()) as Partial<ApiErrorPayload>;
      if (parsed.error?.code) code = parsed.error.code;
      if (parsed.error?.message) message = parsed.error.message;
    } catch {
      // Ignore JSON parse error on non-JSON error responses
    }
    throw new ApiClientError(code, message, response.status);
  }

  return (await response.json()) as T;
}

export const apiClient = {
  async register(input: RegisterInput): Promise<{ user: MeDto["user"] }> {
    return requestJson("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async signIn(input: LoginInput): Promise<void> {
    const csrfRes = await fetch("/api/auth/csrf", { credentials: "include" });
    if (!csrfRes.ok) {
      throw new ApiClientError(
        "INTERNAL_ERROR",
        "Unable to initialize sign-in",
        csrfRes.status,
      );
    }
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
    const body = new URLSearchParams({
      csrfToken,
      email: input.email,
      password: input.password,
      redirect: "false",
    });

    const signInRes = await fetch("/api/auth/callback/credentials", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      credentials: "include",
      redirect: "manual",
    });

    // Verify session was established via /api/me
    const meRes = await fetch("/api/me", { credentials: "include" });
    if (!meRes.ok) {
      throw new ApiClientError(
        "UNAUTHENTICATED",
        "Invalid email or password",
        signInRes.status === 401 ? 401 : 401,
      );
    }
  },

  async signOut(): Promise<void> {
    const csrfRes = await fetch("/api/auth/csrf", { credentials: "include" });
    if (!csrfRes.ok) return;
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
    const body = new URLSearchParams({ csrfToken, redirect: "false" });
    await fetch("/api/auth/signout", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      credentials: "include",
      redirect: "manual",
    });
  },

  async getMe(): Promise<MeDto | null> {
    const response = await fetch("/api/me", { credentials: "include" });
    if (response.status === 401) {
      return null;
    }
    if (!response.ok) {
      let code = "INTERNAL_ERROR";
      let message = "Failed to load profile";
      try {
        const parsed = (await response.json()) as Partial<ApiErrorPayload>;
        if (parsed.error?.code) code = parsed.error.code;
        if (parsed.error?.message) message = parsed.error.message;
      } catch {
        // Ignore parse failure
      }
      throw new ApiClientError(code, message, response.status);
    }
    return (await response.json()) as MeDto;
  },

  async listProjects(params?: {
    type?: ProjectType;
    contributionType?: ContributionType;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedProjectsDto> {
    const query = new URLSearchParams();
    if (params?.type) query.set("type", params.type);
    if (params?.contributionType) {
      query.set("contributionType", params.contributionType);
    }
    if (params?.q) query.set("q", params.q);
    if (params?.page) query.set("page", String(params.page));
    if (params?.limit) query.set("limit", String(params.limit));
    const qs = query.toString();
    return requestJson(`/api/projects${qs ? `?${qs}` : ""}`);
  },

  async getProject(id: string): Promise<{ project: ProjectDetailDto }> {
    return requestJson(`/api/projects/${encodeURIComponent(id)}`);
  },

  async createOrganization(
    input: CreateOrganizationInput,
  ): Promise<{ organization: OrganizationDto }> {
    return requestJson("/api/organizations", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async listMyOrganizations(): Promise<{ organizations: OrganizationDto[] }> {
    return requestJson("/api/organizations/mine");
  },

  async upsertSponsorProfile(
    input: UpsertSponsorProfileInput,
  ): Promise<{ sponsorProfile: SponsorProfileDto }> {
    return requestJson("/api/sponsor-profile", {
      method: "PUT",
      body: JSON.stringify(input),
    });
  },

  async createProject(
    input: CreateProjectInput,
  ): Promise<{ project: ProjectSummaryDto }> {
    return requestJson("/api/projects", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async updateProject(
    id: string,
    input: UpdateProjectInput,
  ): Promise<{ project: ProjectSummaryDto }> {
    return requestJson(`/api/projects/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  async createNeed(
    projectId: string,
    input: CreateNeedInput,
  ): Promise<{ need: NeedDto }> {
    return requestJson(`/api/projects/${encodeURIComponent(projectId)}/needs`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async deleteNeed(
    projectId: string,
    needId: string,
  ): Promise<{ deleted: boolean }> {
    return requestJson(
      `/api/projects/${encodeURIComponent(projectId)}/needs/${encodeURIComponent(needId)}`,
      { method: "DELETE" },
    );
  },

  async createContribution(
    projectId: string,
    input: CreateContributionInput,
  ): Promise<{ contribution: ContributionDto }> {
    return requestJson(
      `/api/projects/${encodeURIComponent(projectId)}/contributions`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  async listProjectContributions(
    projectId: string,
    params?: { status?: ContributionStatus; type?: ContributionType },
  ): Promise<{ contributions: ProjectContributionForNgoDto[] }> {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.type) query.set("type", params.type);
    const qs = query.toString();
    return requestJson(
      `/api/projects/${encodeURIComponent(projectId)}/contributions${qs ? `?${qs}` : ""}`,
    );
  },

  async listMyContributions(params?: {
    status?: ContributionStatus;
    type?: ContributionType;
  }): Promise<{ contributions: MyContributionDto[] }> {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.type) query.set("type", params.type);
    const qs = query.toString();
    return requestJson(`/api/contributions/mine${qs ? `?${qs}` : ""}`);
  },

  async transitionContribution(
    contributionId: string,
    input: TransitionContributionInput,
  ): Promise<{ contribution: ContributionDto }> {
    return requestJson(
      `/api/contributions/${encodeURIComponent(contributionId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
    );
  },
};

export const CONTRIBUTION_TYPE_LABELS: Record<ContributionType, string> = {
  MONEY: "Money Pledge",
  SWAG: "Swag & Merch",
  SPEAKER: "Speaker",
  IN_KIND: "In-Kind Goods",
  VENUE: "Venue / Space",
  CLASSES_TUTORING: "Classes & Tutoring",
};

export const CONTRIBUTION_UNIT_LABELS: Record<ContributionType, string> = {
  MONEY: "amount",
  SWAG: "items",
  SPEAKER: "speakers",
  IN_KIND: "units",
  VENUE: "venues",
  CLASSES_TUTORING: "sessions",
};

export function formatMoneyCents(
  amountCents: number,
  currency: string | null,
): string {
  const code = currency ?? "USD";
  const hasFractionalUnits = amountCents % 100 !== 0;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      ...(hasFractionalUnits
        ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
        : {}),
    }).format(amountCents / 100);
  } catch {
    return `${(amountCents / 100).toFixed(2)} ${code}`;
  }
}

export function formatNeedAmount(
  type: ContributionType,
  value: number,
  currency: string | null,
): string {
  if (type === "MONEY") {
    return formatMoneyCents(value, currency);
  }
  return `${value} ${CONTRIBUTION_UNIT_LABELS[type]}`;
}

export function formatDateRange(
  startsAt: string | null,
  endsAt: string | null,
): string | null {
  if (!startsAt && !endsAt) return null;
  const fmt = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  if (startsAt && endsAt) {
    return `${fmt.format(new Date(startsAt))} – ${fmt.format(new Date(endsAt))}`;
  }
  if (startsAt) return `Starts ${fmt.format(new Date(startsAt))}`;
  return `Ends ${fmt.format(new Date(endsAt!))}`;
}
