import * as functions from "firebase-functions";
import * as admin from "firebase-admin";

// Initialize Firebase Admin
admin.initializeApp();
const db = admin.database();

// Types
interface QueueItem {
  id: string;
  to: string;
  toName?: string;
  subject: string;
  body: string;
  html?: string;
  provider: "outlook" | "gmail";
  status: "pending" | "sending" | "sent" | "failed" | "retry";
  attempts: number;
  maxAttempts: number;
  nextRetry?: number;
  createdAt: number;
  error?: string;
}

interface Credentials {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  email: string;
}

/**
 * Process email queue every 5 minutes
 */
export const processEmailQueue = functions.pubsub
  .schedule("every 5 minutes")
  .onRun(async () => {
    console.log("Processing email queue...");

    try {
      // Get all users
      const usersSnapshot = await db.ref("users").once("value");
      const users = usersSnapshot.val();

      if (!users) {
        console.log("No users found");
        return null;
      }

      let totalProcessed = 0;
      let totalSent = 0;
      let totalFailed = 0;

      for (const userId of Object.keys(users)) {
        const user = users[userId];
        if (!user.queue) continue;

        const now = Date.now();
        const queueItems: QueueItem[] = Object.entries(user.queue)
          .map(([id, item]) => ({ ...(item as QueueItem), id }))
          .filter(
            (item) =>
              item.status === "pending" ||
              (item.status === "retry" && item.nextRetry && item.nextRetry <= now)
          );

        if (queueItems.length === 0) continue;

        console.log(`Processing ${queueItems.length} items for user ${userId}`);

        for (const item of queueItems.slice(0, 5)) {
          // Max 5 per user per run
          try {
            // Get credentials
            const credentials = user.credentials?.[item.provider] as
              | Credentials
              | undefined;

            if (!credentials) {
              console.log(`No ${item.provider} credentials for user ${userId}`);
              continue;
            }

            // Check if token is expired
            if (credentials.expiresAt < Date.now()) {
              console.log(`Token expired for user ${userId}, ${item.provider}`);
              // In production, you'd refresh the token here
              continue;
            }

            // Update status to sending
            await db
              .ref(`users/${userId}/queue/${item.id}/status`)
              .set("sending");

            // Send email (simplified - in production, implement actual API calls)
            const success = await sendEmail(item, credentials);

            if (success) {
              // Remove from queue
              await db.ref(`users/${userId}/queue/${item.id}`).remove();
              totalSent++;
            } else {
              throw new Error("Send failed");
            }

            totalProcessed++;
          } catch (error) {
            console.error(`Failed to process item ${item.id}:`, error);

            const attempts = item.attempts + 1;
            if (attempts >= item.maxAttempts) {
              // Move to DLQ
              await db.ref(`users/${userId}/dlq/${item.id}`).set({
                ...item,
                attempts,
                status: "failed",
                failedAt: Date.now(),
              });
              await db.ref(`users/${userId}/queue/${item.id}`).remove();
            } else {
              // Schedule retry
              const retryDelays = [60000, 300000, 900000];
              await db.ref(`users/${userId}/queue/${item.id}`).update({
                status: "retry",
                attempts,
                nextRetry: Date.now() + retryDelays[attempts - 1],
              });
            }

            totalFailed++;
          }
        }
      }

      console.log(
        `Queue processing complete: ${totalProcessed} processed, ${totalSent} sent, ${totalFailed} failed`
      );
      return null;
    } catch (error) {
      console.error("Queue processing error:", error);
      return null;
    }
  });

/**
 * Refresh tokens every 5 minutes
 */
export const refreshTokens = functions.pubsub
  .schedule("every 5 minutes")
  .onRun(async () => {
    console.log("Checking for tokens to refresh...");

    try {
      const usersSnapshot = await db.ref("users").once("value");
      const users = usersSnapshot.val();

      if (!users) return null;

      const REFRESH_BUFFER_MS = 10 * 60 * 1000; // 10 minutes
      let refreshed = 0;

      for (const userId of Object.keys(users)) {
        const credentials = users[userId].credentials;
        if (!credentials) continue;

        for (const provider of ["outlook", "gmail"] as const) {
          const creds = credentials[provider] as Credentials | undefined;
          if (!creds) continue;

          if (creds.expiresAt - Date.now() < REFRESH_BUFFER_MS) {
            console.log(`Refreshing ${provider} token for user ${userId}`);

            try {
              const newCreds = await refreshProviderToken(
                provider,
                creds.refreshToken
              );

              await db.ref(`users/${userId}/credentials/${provider}`).update({
                accessToken: newCreds.accessToken,
                refreshToken: newCreds.refreshToken || creds.refreshToken,
                expiresAt: newCreds.expiresAt,
                lastRefresh: Date.now(),
              });

              refreshed++;
            } catch (error) {
              console.error(
                `Failed to refresh ${provider} token for user ${userId}:`,
                error
              );
            }
          }
        }
      }

      console.log(`Token refresh complete: ${refreshed} tokens refreshed`);
      return null;
    } catch (error) {
      console.error("Token refresh error:", error);
      return null;
    }
  });

/**
 * Poll inboxes every 10 minutes
 */
export const pollInboxes = functions.pubsub
  .schedule("every 10 minutes")
  .onRun(async () => {
    console.log("Polling inboxes...");

    // In production, implement inbox polling logic here
    // This would call the Gmail/Outlook APIs to check for new messages
    // and match them to existing threads

    return null;
  });

// Helper functions

async function sendEmail(
  item: QueueItem,
  credentials: Credentials
): Promise<boolean> {
  // In production, implement actual email sending via Gmail/Outlook APIs
  // This is a placeholder that simulates sending

  if (item.provider === "gmail") {
    const response = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${credentials.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          raw: createGmailRaw(item, credentials.email),
        }),
      }
    );

    return response.ok;
  } else {
    const response = await fetch(
      "https://graph.microsoft.com/v1.0/me/sendMail",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${credentials.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            subject: item.subject,
            body: {
              contentType: item.html ? "HTML" : "Text",
              content: item.html || item.body,
            },
            toRecipients: [
              {
                emailAddress: {
                  address: item.to,
                  name: item.toName,
                },
              },
            ],
          },
          saveToSentItems: true,
        }),
      }
    );

    return response.ok;
  }
}

function createGmailRaw(item: QueueItem, fromEmail: string): string {
  const headers = [
    `From: ${fromEmail}`,
    `To: ${item.toName ? `${item.toName} <${item.to}>` : item.to}`,
    `Subject: ${item.subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset=UTF-8`,
  ].join("\r\n");

  const email = headers + "\r\n\r\n" + item.body;

  return Buffer.from(email)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function refreshProviderToken(
  provider: "outlook" | "gmail",
  refreshToken: string
): Promise<{ accessToken: string; refreshToken?: string; expiresAt: number }> {
  const config = functions.config();

  if (provider === "gmail") {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.gmail?.client_id || "",
        client_secret: config.gmail?.client_secret || "",
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    const data = await response.json();
    return {
      accessToken: data.access_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    };
  } else {
    const response = await fetch(
      "https://login.microsoftonline.com/common/oauth2/v2.0/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: config.outlook?.client_id || "",
          client_secret: config.outlook?.client_secret || "",
          refresh_token: refreshToken,
          grant_type: "refresh_token",
          scope:
            "https://graph.microsoft.com/Mail.ReadWrite https://graph.microsoft.com/Mail.Send offline_access",
        }),
      }
    );

    const data = await response.json();
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    };
  }
}
