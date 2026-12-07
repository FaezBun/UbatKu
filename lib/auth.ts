// UbatKu — Auth.js v5 configuration (design.md §10 "Auth (v2.1)").
// Self-hosted: Google OAuth + email/password credentials, JWT cookie session.
import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { db } from "./db";

const providers: NextAuthConfig["providers"] = [
  Credentials({
    credentials: { email: { label: "Email" }, password: { label: "Password" } },
    authorize: async (credentials) => {
      const email = String(credentials?.email ?? "")
        .toLowerCase()
        .trim();
      const password = String(credentials?.password ?? "");
      if (!email || !password) return null;

      const user = await db.user.findUnique({ where: { email } });
      if (!user?.passwordHash) return null;
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) return null;

      return { id: user.id, email: user.email, name: user.name };
    },
  }),
];

// Google OAuth is enabled only when the OAuth client is configured (AUTH_GOOGLE_ID/SECRET).
if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(Google({ authorization: { params: { prompt: "select_account" } } }));
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true, // self-hosted behind a reverse proxy
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers,
  callbacks: {
    // First Google sign-in: create/link the local user row.
    async signIn({ user, account }) {
      if (account?.provider === "google" && user?.email) {
        const email = user.email.toLowerCase();
        await db.user.upsert({
          where: { email },
          update: {
            googleSub: account.providerAccountId,
            name: user.name ?? undefined,
          },
          create: {
            email,
            name: user.name ?? null,
            googleSub: account.providerAccountId,
          },
        });
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (user?.id) token.sub = user.id;
      // Google sign-in: user.id is the Google profile sub, NOT the local
      // User row id — and Rekod.userId is an FK to User. Resolve the real
      // row (created/linked in the signIn callback) so owner-scoped queries
      // and record creation use a valid id. Without this, the first save
      // fails with a foreign-key violation ("Ralat sistem").
      if (account?.provider === "google" && user?.email) {
        const row = await db.user.findUnique({
          where: { email: user.email.toLowerCase() },
        });
        if (row) token.sub = row.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.sub && session.user) {
        (session.user as { id?: string }).id = token.sub;
      }
      return session;
    },
  },
});

/** Route-handler helper: returns the session user id, or null when unauthenticated. */
export async function getSessionUserId(): Promise<string | null> {
  const session = await auth();
  const id = (session?.user as { id?: string } | undefined)?.id;
  return id ?? null;
}
