import { type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/config";
import { getAdminDatabase } from "@/lib/firebase/admin";

export const authOptions: NextAuthOptions = {
  providers: [
    // Email/Password authentication
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        action: { label: "Action", type: "text" }, // "login" or "register"
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email and password required");
        }

        const auth = getFirebaseAuth();

        try {
          let userCredential;

          if (credentials.action === "register") {
            // Create new user
            userCredential = await createUserWithEmailAndPassword(
              auth,
              credentials.email,
              credentials.password
            );

            // Create user profile in database
            const db = getAdminDatabase();
            await db.ref(`users/${userCredential.user.uid}/profile`).set({
              email: credentials.email,
              displayName: credentials.email.split("@")[0],
              createdAt: Date.now(),
              lastLogin: Date.now(),
            });

            // Set default settings
            await db.ref(`users/${userCredential.user.uid}/settings`).set({
              defaultProvider: "gmail",
              automationEnabled: false,
              etaFollowUpEnabled: true,
              etaIntervalHours: 4,
              workingHoursStart: "08:00",
              workingHoursEnd: "18:00",
              timezone: "America/Chicago",
            });
          } else {
            // Sign in existing user
            userCredential = await signInWithEmailAndPassword(
              auth,
              credentials.email,
              credentials.password
            );

            // Update last login
            const db = getAdminDatabase();
            await db
              .ref(`users/${userCredential.user.uid}/profile/lastLogin`)
              .set(Date.now());
          }

          return {
            id: userCredential.user.uid,
            email: userCredential.user.email,
            name:
              userCredential.user.displayName ||
              credentials.email.split("@")[0],
          };
        } catch (error: unknown) {
          const firebaseError = error as { code?: string; message?: string };
          console.error("Auth error:", firebaseError);

          if (firebaseError.code === "auth/user-not-found") {
            throw new Error("No account found with this email");
          }
          if (firebaseError.code === "auth/wrong-password") {
            throw new Error("Invalid password");
          }
          if (firebaseError.code === "auth/email-already-in-use") {
            throw new Error("Email already registered");
          }
          if (firebaseError.code === "auth/weak-password") {
            throw new Error("Password must be at least 6 characters");
          }

          throw new Error(firebaseError.message || "Authentication failed");
        }
      },
    }),

    // Google OAuth (for login convenience, not email access)
    GoogleProvider({
      clientId: process.env.GMAIL_CLIENT_ID!,
      clientSecret: process.env.GMAIL_CLIENT_SECRET!,
    }),
  ],

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        (session.user as { id: string }).id = token.uid as string;
      }
      return session;
    },
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },

  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },

  secret: process.env.NEXTAUTH_SECRET,
};
