import type { NextAuthOptions } from "next-auth";
import type { Provider } from "next-auth/providers/index";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@repo/db";
import { z } from "zod";

const providers: Provider[] = [];

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    })
  );
}

// Local-only sign-in so the merchant flows can be exercised without Google
// credentials. Guarded twice: a production build can never register it, and it
// additionally requires an explicit opt-in flag. Never set ALLOW_DEV_LOGIN in a
// deployed environment.
const devLoginAllowed =
  process.env.NODE_ENV !== "production" && process.env.ALLOW_DEV_LOGIN === "true";

if (devLoginAllowed) {
  providers.push(
    CredentialsProvider({
      id: "dev",
      name: "Developer login",
      credentials: { email: { label: "Email", type: "email" } },
      async authorize(raw) {
        const parsed = z.object({ email: z.string().email() }).safeParse(raw);
        if (!parsed.success) return null;
        return { id: parsed.data.email, email: parsed.data.email, name: parsed.data.email };
      },
    })
  );
}

export const authOptions: NextAuthOptions = {
  providers,
  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/signin" },
  // Cookies are scoped by host, not by port, so on localhost this console and
  // the wallet would otherwise overwrite each other's session cookie.
  cookies: {
    sessionToken: {
      name: "paytm-merchant.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    csrfToken: {
      name: "paytm-merchant.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    callbackUrl: {
      name: "paytm-merchant.callback-url",
      options: { sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" },
    },
  },
  callbacks: {
    async signIn({ user }) {
      if (!user.email) return false;

      // A merchant and their wallet are created together on first sign-in, so a
      // merchant can never exist without somewhere to receive money.
      await db.$transaction(async (tx) => {
        const merchant = await tx.merchant.upsert({
          where: { email: user.email as string },
          update: { name: user.name ?? undefined },
          create: { email: user.email as string, name: user.name ?? null, auth_type: "Google" },
        });

        const balance = await tx.balance.findUnique({ where: { merchantId: merchant.id } });
        if (!balance) {
          await tx.balance.create({ data: { merchantId: merchant.id, amount: 0, locked: 0 } });
        }
      });

      return true;
    },
    async jwt({ token, user }) {
      // Resolve the database id once at sign-in; the OAuth subject is not it.
      if (user?.email) {
        const merchant = await db.merchant.findUnique({
          where: { email: user.email },
          select: { id: true },
        });
        if (merchant) token.merchantId = merchant.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && typeof token.merchantId === "number") {
        session.user.merchantId = token.merchantId;
      }
      return session;
    },
  },
};

export const isDevLoginEnabled = devLoginAllowed;
export const isGoogleEnabled = providers.some((p) => p.id === "google");
