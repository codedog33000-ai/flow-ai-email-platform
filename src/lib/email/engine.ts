import type { Thread, Message, QueueItem, Shipment } from "@/types";
import type {
  EmailProvider,
  EmailCredentials,
  SendEmailParams,
  SendEmailResult,
  PollResult,
} from "./types";
import { outlookProvider } from "./providers/outlook";
import { gmailProvider } from "./providers/gmail";
import { tokenManager } from "./services/token-manager";
import { threadManager } from "./services/thread-manager";
import { queueManager } from "./services/queue-manager";
import {
  createThread,
  updateThread,
  createMessage,
  getCredentials,
  storeCredentials,
} from "@/lib/firebase/client";

interface EmailEngineConfig {
  userId: string;
}

/**
 * EmailEngine orchestrates all email operations.
 * It handles sending, receiving, threading, and queuing.
 */
export class EmailEngine {
  private userId: string;

  constructor(config: EmailEngineConfig) {
    this.userId = config.userId;
  }

  /**
   * Send an email immediately (not queued)
   */
  async sendImmediate(
    provider: EmailProvider,
    params: SendEmailParams
  ): Promise<SendEmailResult> {
    try {
      const encryptedCreds = await getCredentials(this.userId, provider);
      if (!encryptedCreds) {
        return { success: false, error: `No ${provider} credentials found` };
      }

      let credentials = tokenManager.decryptCredentials(encryptedCreds);
      credentials = await tokenManager.refreshIfNeeded(provider, credentials);

      // Update credentials if refreshed
      if (credentials.expiresAt !== encryptedCreds.expiresAt) {
        await storeCredentials(
          this.userId,
          provider,
          tokenManager.encryptCredentials(credentials)
        );
      }

      const providerInstance =
        provider === "outlook" ? outlookProvider : gmailProvider;

      return providerInstance.send(credentials, params);
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  /**
   * Queue an email for sending
   */
  async queueEmail(
    provider: EmailProvider,
    params: SendEmailParams & {
      threadId?: string;
      shipmentId?: string;
      priority?: "high" | "normal" | "low";
    }
  ): Promise<string> {
    return queueManager.queueEmail({
      ...params,
      userId: this.userId,
      provider,
    });
  }

  /**
   * Send an ETA request email for a shipment
   */
  async sendEtaRequest(
    shipment: Shipment,
    provider: EmailProvider,
    existingThread?: Thread,
    existingMessages?: Message[]
  ): Promise<{ success: boolean; threadId?: string; error?: string }> {
    try {
      const subject = existingThread
        ? threadManager.getReplySubject(existingThread.subject)
        : `ETA Request - Load #${shipment.loadNumber}`;

      const body = this.generateEtaRequestBody(shipment);

      let inReplyTo: string | undefined;
      let references: string | undefined;

      if (existingThread && existingMessages) {
        inReplyTo = threadManager.getInReplyTo(existingThread, existingMessages);
        references = threadManager.buildReferences(existingThread, existingMessages);
      }

      const messageId = threadManager.generateMessageId();

      // Send or queue the email
      const queueId = await this.queueEmail(provider, {
        to: shipment.carrier.email,
        toName: shipment.carrier.contact,
        subject,
        body,
        html: this.generateEtaRequestHtml(shipment),
        messageId,
        inReplyTo,
        references,
        threadId: existingThread?.id,
        shipmentId: shipment.id,
        priority: "normal",
      });

      // Create or update thread
      let threadId = existingThread?.id;

      if (!threadId) {
        threadId = await createThread(this.userId, {
          shipmentId: shipment.id,
          carrier: shipment.carrier,
          subject,
          messageIds: [messageId],
          externalIds: [],
          lastMessageAt: Date.now(),
          lastMessageFrom: "you",
          status: "waiting_reply",
          provider,
          messageCount: 1,
          startedAt: Date.now(),
          automationInitiated: true,
        });
      } else {
        await updateThread(this.userId, threadId, {
          messageIds: [...(existingThread!.messageIds || []), messageId],
          lastMessageAt: Date.now(),
          lastMessageFrom: "you",
          status: "waiting_reply",
          messageCount: (existingThread!.messageCount || 0) + 1,
        });
      }

      // Create message record
      await createMessage(this.userId, {
        threadId,
        messageId,
        from: "you",
        to: shipment.carrier.email,
        subject,
        body,
        htmlBody: this.generateEtaRequestHtml(shipment),
        direction: "outbound",
        timestamp: Date.now(),
        status: "sent",
        automationGenerated: true,
      });

      return { success: true, threadId };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  /**
   * Poll for new emails
   */
  async pollInbox(provider: EmailProvider, since?: number): Promise<PollResult> {
    try {
      const encryptedCreds = await getCredentials(this.userId, provider);
      if (!encryptedCreds) {
        return { messages: [] };
      }

      let credentials = tokenManager.decryptCredentials(encryptedCreds);
      credentials = await tokenManager.refreshIfNeeded(provider, credentials);

      // Update credentials if refreshed
      if (credentials.expiresAt !== encryptedCreds.expiresAt) {
        await storeCredentials(
          this.userId,
          provider,
          tokenManager.encryptCredentials(credentials)
        );
      }

      const providerInstance =
        provider === "outlook" ? outlookProvider : gmailProvider;

      return providerInstance.poll(credentials, since);
    } catch (error) {
      console.error(`Poll error for ${provider}:`, error);
      return { messages: [] };
    }
  }

  /**
   * Process incoming messages and match to threads
   */
  async processIncomingMessages(
    messages: PollResult["messages"],
    threads: Thread[],
    existingMessages: Message[],
    provider: EmailProvider
  ): Promise<{ newMessages: number; threadsUpdated: number }> {
    let newMessages = 0;
    let threadsUpdated = 0;

    for (const message of messages) {
      // Check if message already exists
      const exists = existingMessages.some(
        (m) => m.messageId === message.messageId
      );
      if (exists) continue;

      // Find matching thread
      const thread = threadManager.findThreadForMessage(
        message,
        threads,
        existingMessages
      );

      if (!thread) continue; // Only track messages for existing threads

      // Create message record
      await createMessage(this.userId, {
        threadId: thread.id,
        messageId: message.messageId,
        outlookId: provider === "outlook" ? message.id : undefined,
        gmailId: provider === "gmail" ? message.id : undefined,
        from: message.from,
        to: message.to,
        subject: message.subject,
        body: message.body,
        htmlBody: message.htmlBody,
        direction: "inbound",
        timestamp: message.timestamp,
        status: "delivered",
        automationGenerated: false,
      });

      // Update thread
      await updateThread(this.userId, thread.id, {
        lastMessageAt: message.timestamp,
        lastMessageFrom: message.from,
        status: "active",
        messageCount: thread.messageCount + 1,
        messageIds: [...thread.messageIds, message.messageId],
        externalIds: [...thread.externalIds, message.id],
      });

      newMessages++;
      threadsUpdated++;
    }

    return { newMessages, threadsUpdated };
  }

  /**
   * Generate ETA request email body (plain text)
   */
  private generateEtaRequestBody(shipment: Shipment): string {
    return `Hi ${shipment.carrier.contact || "Driver"},

Could you please provide an updated ETA for Load #${shipment.loadNumber}?

Pickup: ${shipment.pickup.city}, ${shipment.pickup.state}
Delivery: ${shipment.delivery.city}, ${shipment.delivery.state}

Thank you for the update!

Best regards`;
  }

  /**
   * Generate ETA request email body (HTML)
   */
  private generateEtaRequestHtml(shipment: Shipment): string {
    return `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
  <p>Hi ${shipment.carrier.contact || "Driver"},</p>

  <p>Could you please provide an updated ETA for <strong>Load #${shipment.loadNumber}</strong>?</p>

  <table style="border-collapse: collapse; margin: 16px 0;">
    <tr>
      <td style="padding: 8px; border: 1px solid #ddd; background: #f9f9f9;"><strong>Pickup</strong></td>
      <td style="padding: 8px; border: 1px solid #ddd;">${shipment.pickup.city}, ${shipment.pickup.state}</td>
    </tr>
    <tr>
      <td style="padding: 8px; border: 1px solid #ddd; background: #f9f9f9;"><strong>Delivery</strong></td>
      <td style="padding: 8px; border: 1px solid #ddd;">${shipment.delivery.city}, ${shipment.delivery.state}</td>
    </tr>
  </table>

  <p>Thank you for the update!</p>

  <p>Best regards</p>
</body>
</html>`;
  }
}

// Factory function
export function createEmailEngine(userId: string): EmailEngine {
  return new EmailEngine({ userId });
}
