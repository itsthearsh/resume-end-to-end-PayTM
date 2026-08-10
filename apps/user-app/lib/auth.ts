import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@repo/db";
import bcrypt from "bcryptjs";
import { credentialsSchema } from "./validation";

// A real bcrypt hash of a value nobody can supply. Comparing against it when the
// phone is unknown keeps the failure path the same cost as a wrong password, so
// response timing does not reveal which numbers are registered.
const DUMMY_HASH = "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Phone",
      credentials: {
        phone: { label: "Phone", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;

        const { phone, password } = parsed.data;
        const user = await db.user.findUnique({ where: { phone } });

        if (!user) {
          await bcrypt.compare(password, DUMMY_HASH);
          return null;
        }

        const passwordMatches = await bcrypt.compare(password, user.password);
        if (!passwordMatches) return null;

        return { id: String(user.id), name: user.name ?? undefined, email: user.email };
      },
    }),
  ],
  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/signin" },
  // Cookies are scoped by host, not by port, so on localhost the wallet and the
  // merchant console would otherwise overwrite each other's session cookie.
  cookies: {
    sessionToken: {
      name: "paytm-user.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    csrfToken: {
      name: "paytm-user.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    callbackUrl: {
      name: "paytm-user.callback-url",
      options: { sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" },
    },
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.sub = user.id;
      return token;
    },
    async session({ session, token }) {
      // token.sub is the only identity the rest of the app trusts (rule 8).
      if (session.user && token.sub) session.user.id = token.sub;
      return session;
    },
  },
};
