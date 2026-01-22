import {
  initializeApp,
  getApps,
  cert,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getDatabase, type Database } from "firebase-admin/database";

let adminApp: App;
let adminAuth: Auth;
let adminDatabase: Database;

function getAdminApp(): App {
  if (!adminApp) {
    const existingApps = getApps();
    if (existingApps.length > 0) {
      adminApp = existingApps[0];
    } else {
      const serviceAccount: ServiceAccount = {
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      };

      adminApp = initializeApp({
        credential: cert(serviceAccount),
        databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
      });
    }
  }
  return adminApp;
}

export function getAdminAuth(): Auth {
  if (!adminAuth) {
    adminAuth = getAuth(getAdminApp());
  }
  return adminAuth;
}

export function getAdminDatabase(): Database {
  if (!adminDatabase) {
    adminDatabase = getDatabase(getAdminApp());
  }
  return adminDatabase;
}

// Helper function to get user data from database
export async function getUserData(userId: string) {
  const db = getAdminDatabase();
  const snapshot = await db.ref(`users/${userId}`).once("value");
  return snapshot.val();
}

// Helper function to update user data
export async function updateUserData(
  userId: string,
  data: Record<string, unknown>
) {
  const db = getAdminDatabase();
  await db.ref(`users/${userId}`).update(data);
}
