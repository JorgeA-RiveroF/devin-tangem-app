import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import type { UserRole } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { loginSchema, userRoleSchema } from "@/lib/schemas";
import { authenticateUser } from "@/services/auth";

declare module "next-auth" {
  interface User {
    role?: UserRole;
  }

  interface Session {
    user: {
      id: string;
      role?: UserRole;
    } & DefaultSession["user"];
  }
}

export interface SessionActor {
  userId: string;
  email: string;
  name: string;
  role: UserRole | null;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }
        const user = await authenticateUser(parsed.data);
        if (!user) {
          return null;
        }
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        if (typeof token.sub === "string") {
          session.user.id = token.sub;
        }
        const parsedRole = userRoleSchema.safeParse(token.role);
        if (parsedRole.success) {
          session.user.role = parsedRole.data;
        }
      }
      return session;
    },
  },
});

export async function getSessionActor(): Promise<SessionActor | null> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    return null;
  }
  const parsedRole = userRoleSchema.safeParse(session.user.role);
  return {
    userId: session.user.id,
    email: session.user.email,
    name: session.user.name ?? "",
    role: parsedRole.success ? parsedRole.data : null,
  };
}

export async function requireAuth(): Promise<SessionActor> {
  const actor = await getSessionActor();
  if (!actor) {
    throw new AppError("UNAUTHENTICATED", "Authentication is required");
  }
  return actor;
}

export function requireRole<R extends UserRole>(
  actor: SessionActor,
  allowedRoles: readonly R[],
): SessionActor & { role: R } {
  if (!actor.role) {
    throw new AppError("FORBIDDEN", "User does not have an assigned role");
  }
  if (!allowedRoles.includes(actor.role as R)) {
    throw new AppError(
      "FORBIDDEN",
      `Role ${actor.role} is not allowed to perform this action`,
    );
  }
  return { ...actor, role: actor.role as R };
}
