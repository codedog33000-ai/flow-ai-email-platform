import type {
  EmailProviderInterface,
  EmailCredentials,
  SendEmailParams,
  SendEmailResult,
  PollResult,
  EmailMessage,
} from "../types";

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export class GmailProvider implements EmailProviderInterface {
  private clientId: string;
  private clientSecret: string;

  constructor() {
    this.clientId = process.env.GMAIL_CLIENT_ID || "";
    this.clientSecret = process.env.GMAIL_CLIENT_SECRET || "";
  }

  private createRawEmail(params: SendEmailParams, fromEmail: string): string {
    const messageId =
      params.messageId ||
      `<${Date.now()}.${Math.random().toString(36).substr(2, 9)}@flowai.app>`;

    const boundary = `----=_Part_${Date.now()}`;

    let headers = [
      `From: ${fromEmail}`,
      `To: ${params.toName ? `${params.toName} <${params.to}>` : params.to}`,
      `Subject: ${params.subject}`,
      `Message-ID: ${messageId}`,
      `Date: ${new Date().toUTCString()}`,
      `MIME-Version: 1.0`,
    ];

    if (params.inReplyTo) {
      headers.push(`In-Reply-To: ${params.inReplyTo}`);
      headers.push(`References: ${params.references || params.inReplyTo}`);
    }

    let body: string;
    if (params.html) {
      headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
      body = [
        `--${boundary}`,
        `Content-Type: text/plain; charset=UTF-8`,
        ``,
        params.body,
        `--${boundary}`,
        `Content-Type: text/html; charset=UTF-8`,
        ``,
        params.html,
        `--${boundary}--`,
      ].join("\r\n");
    } else {
      headers.push(`Content-Type: text/plain; charset=UTF-8`);
      body = params.body;
    }

    const email = headers.join("\r\n") + "\r\n\r\n" + body;

    // Base64url encode
    return Buffer.from(email)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  }

  async send(
    credentials: EmailCredentials,
    params: SendEmailParams
  ): Promise<SendEmailResult> {
    try {
      const messageId =
        params.messageId ||
        `<${Date.now()}.${Math.random().toString(36).substr(2, 9)}@flowai.app>`;

      const raw = this.createRawEmail(
        { ...params, messageId },
        credentials.email
      );

      const response = await fetch(`${GMAIL_API}/users/me/messages/send`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${credentials.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ raw }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || "Failed to send email");
      }

      const data = await response.json();

      return {
        success: true,
        messageId,
        externalId: data.id,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  async poll(
    credentials: EmailCredentials,
    since?: number
  ): Promise<PollResult> {
    try {
      // Build query for messages received after 'since'
      const query = since
        ? `after:${Math.floor(since / 1000)}`
        : "newer_than:7d";

      const listResponse = await fetch(
        `${GMAIL_API}/users/me/messages?q=${encodeURIComponent(query)}&maxResults=50`,
        {
          headers: {
            Authorization: `Bearer ${credentials.accessToken}`,
          },
        }
      );

      if (!listResponse.ok) {
        throw new Error("Failed to list messages");
      }

      const listData = await listResponse.json();
      const messageIds = (listData.messages || []).map(
        (m: { id: string }) => m.id
      );

      if (messageIds.length === 0) {
        return { messages: [] };
      }

      // Fetch full message details (batch for efficiency)
      const messages: EmailMessage[] = [];

      for (const id of messageIds.slice(0, 20)) {
        // Limit to 20 for performance
        try {
          const msgResponse = await fetch(
            `${GMAIL_API}/users/me/messages/${id}?format=full`,
            {
              headers: {
                Authorization: `Bearer ${credentials.accessToken}`,
              },
            }
          );

          if (!msgResponse.ok) continue;

          const msgData = await msgResponse.json();
          const headers = msgData.payload?.headers || [];

          const getHeader = (name: string) =>
            headers.find(
              (h: { name: string; value: string }) =>
                h.name.toLowerCase() === name.toLowerCase()
            )?.value;

          // Extract body
          let body = "";
          let htmlBody: string | undefined;

          if (msgData.payload?.body?.data) {
            body = Buffer.from(msgData.payload.body.data, "base64url").toString(
              "utf-8"
            );
          } else if (msgData.payload?.parts) {
            for (const part of msgData.payload.parts) {
              if (part.mimeType === "text/plain" && part.body?.data) {
                body = Buffer.from(part.body.data, "base64url").toString(
                  "utf-8"
                );
              } else if (part.mimeType === "text/html" && part.body?.data) {
                htmlBody = Buffer.from(part.body.data, "base64url").toString(
                  "utf-8"
                );
              }
            }
          }

          messages.push({
            id: msgData.id,
            messageId:
              getHeader("Message-ID") || `<gmail-${msgData.id}@gmail.com>`,
            from: getHeader("From") || "",
            to: getHeader("To") || "",
            subject: getHeader("Subject") || "",
            body: body || msgData.snippet || "",
            htmlBody,
            timestamp: parseInt(msgData.internalDate) || Date.now(),
            isRead: !msgData.labelIds?.includes("UNREAD"),
            inReplyTo: getHeader("In-Reply-To"),
            references: getHeader("References"),
          });
        } catch {
          continue;
        }
      }

      return {
        messages,
        historyId: listData.resultSizeEstimate?.toString(),
      };
    } catch (error) {
      console.error("Gmail poll error:", error);
      return { messages: [] };
    }
  }

  async refreshToken(refreshToken: string): Promise<EmailCredentials> {
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to refresh Gmail token");
    }

    const data = await response.json();

    return {
      accessToken: data.access_token,
      refreshToken: refreshToken, // Gmail doesn't return new refresh token
      expiresAt: Date.now() + data.expires_in * 1000,
      email: "", // Will be populated by getUserEmail
    };
  }

  async getUserEmail(credentials: EmailCredentials): Promise<string> {
    const response = await fetch(`${GMAIL_API}/users/me/profile`, {
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to get user email");
    }

    const data = await response.json();
    return data.emailAddress;
  }
}

export const gmailProvider = new GmailProvider();
