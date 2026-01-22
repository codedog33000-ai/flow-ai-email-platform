// Email provider types
export type EmailProvider = "outlook" | "gmail";

export interface EmailCredentials {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  email: string;
}

export interface SendEmailParams {
  to: string;
  toName?: string;
  subject: string;
  body: string;
  html?: string;
  inReplyTo?: string;
  references?: string;
  messageId?: string;
}

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  externalId?: string;
  error?: string;
}

export interface EmailMessage {
  id: string;
  messageId: string; // RFC 5322 Message-ID
  from: string;
  to: string;
  subject: string;
  body: string;
  htmlBody?: string;
  timestamp: number;
  isRead: boolean;
  threadId?: string;
  inReplyTo?: string;
  references?: string;
}

export interface PollResult {
  messages: EmailMessage[];
  historyId?: string;
  deltaToken?: string;
}

export interface EmailProviderInterface {
  send(
    credentials: EmailCredentials,
    params: SendEmailParams
  ): Promise<SendEmailResult>;
  poll(
    credentials: EmailCredentials,
    since?: number
  ): Promise<PollResult>;
  refreshToken(refreshToken: string): Promise<EmailCredentials>;
  getUserEmail(credentials: EmailCredentials): Promise<string>;
}
