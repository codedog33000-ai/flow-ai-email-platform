import type {
  EmailProviderInterface,
  EmailCredentials,
  SendEmailParams,
  SendEmailResult,
  PollResult,
  EmailMessage,
} from "../types";

const GRAPH_API = "https://graph.microsoft.com/v1.0";
const TOKEN_URL = "https://login.microsoftonline.com/common/oauth2/v2.0/token";

export class OutlookProvider implements EmailProviderInterface {
  private clientId: string;
  private clientSecret: string;

  constructor() {
    this.clientId = process.env.OUTLOOK_CLIENT_ID || "";
    this.clientSecret = process.env.OUTLOOK_CLIENT_SECRET || "";
  }

  async send(
    credentials: EmailCredentials,
    params: SendEmailParams
  ): Promise<SendEmailResult> {
    try {
      // Generate RFC 5322 Message-ID if not provided
      const messageId =
        params.messageId ||
        `<${Date.now()}.${Math.random().toString(36).substr(2, 9)}@flowai.app>`;

      const emailPayload: Record<string, unknown> = {
        message: {
          subject: params.subject,
          body: {
            contentType: params.html ? "HTML" : "Text",
            content: params.html || params.body,
          },
          toRecipients: [
            {
              emailAddress: {
                address: params.to,
                name: params.toName || params.to,
              },
            },
          ],
          internetMessageHeaders: [
            {
              name: "X-Message-ID",
              value: messageId,
            },
          ],
        },
        saveToSentItems: true,
      };

      // Add threading headers if replying
      if (params.inReplyTo) {
        (
          emailPayload.message as { internetMessageHeaders: Array<{ name: string; value: string }> }
        ).internetMessageHeaders.push(
          {
            name: "In-Reply-To",
            value: params.inReplyTo,
          },
          {
            name: "References",
            value: params.references || params.inReplyTo,
          }
        );
      }

      const response = await fetch(`${GRAPH_API}/me/sendMail`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${credentials.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(emailPayload),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || "Failed to send email");
      }

      return {
        success: true,
        messageId,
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
      // Get messages from inbox received after 'since' timestamp
      const filter = since
        ? `&$filter=receivedDateTime ge ${new Date(since).toISOString()}`
        : "";

      const response = await fetch(
        `${GRAPH_API}/me/mailFolders/inbox/messages?$top=50&$orderby=receivedDateTime desc${filter}`,
        {
          headers: {
            Authorization: `Bearer ${credentials.accessToken}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.ok) {
        throw new Error("Failed to fetch messages");
      }

      const data = await response.json();
      const messages: EmailMessage[] = (data.value || []).map(
        (msg: Record<string, unknown>) => ({
          id: msg.id as string,
          messageId:
            (msg.internetMessageId as string) ||
            `<outlook-${msg.id}@graph.microsoft.com>`,
          from:
            (
              (msg.from as { emailAddress?: { address?: string } })
                ?.emailAddress?.address
            ) || "",
          to:
            (
              (msg.toRecipients as Array<{ emailAddress?: { address?: string } }>)?.[0]
                ?.emailAddress?.address
            ) || "",
          subject: (msg.subject as string) || "",
          body:
            ((msg.body as { content?: string })?.content) || "",
          htmlBody: (msg.body as { contentType?: string })?.contentType === "html"
            ? (msg.body as { content?: string })?.content
            : undefined,
          timestamp: new Date(msg.receivedDateTime as string).getTime(),
          isRead: msg.isRead as boolean,
          inReplyTo: undefined, // Would need to parse headers
        })
      );

      return { messages };
    } catch (error) {
      console.error("Outlook poll error:", error);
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
        scope:
          "https://graph.microsoft.com/Mail.ReadWrite https://graph.microsoft.com/Mail.Send https://graph.microsoft.com/User.Read offline_access",
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to refresh Outlook token");
    }

    const data = await response.json();

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresAt: Date.now() + data.expires_in * 1000,
      email: "", // Will be populated by getUserEmail
    };
  }

  async getUserEmail(credentials: EmailCredentials): Promise<string> {
    const response = await fetch(`${GRAPH_API}/me`, {
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to get user email");
    }

    const data = await response.json();
    return data.mail || data.userPrincipalName;
  }
}

export const outlookProvider = new OutlookProvider();
