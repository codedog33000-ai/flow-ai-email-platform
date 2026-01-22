import type { QueueItem } from "@/types";
import type { EmailProvider, SendEmailParams, SendEmailResult } from "../types";
import { outlookProvider } from "../providers/outlook";
import { gmailProvider } from "../providers/gmail";
import { tokenManager } from "./token-manager";
import { threadManager } from "./thread-manager";
import {
  addToQueue,
  updateQueueItem,
  removeFromQueue,
  moveToDeadLetterQueue,
  getCredentials,
  storeCredentials,
} from "@/lib/firebase/client";

interface QueueEmailParams extends SendEmailParams {
  userId: string;
  provider: EmailProvider;
  threadId?: string;
  shipmentId?: string;
  priority?: "high" | "normal" | "low";
}

export class QueueManager {
  private maxAttempts = 3;
  private retryDelays = [60000, 300000, 900000]; // 1min, 5min, 15min

  /**
   * Add an email to the send queue
   */
  async queueEmail(params: QueueEmailParams): Promise<string> {
    const messageId =
      params.messageId || threadManager.generateMessageId();

    const queueItem: Omit<QueueItem, "id"> = {
      to: params.to,
      toName: params.toName,
      subject: params.subject,
      body: params.body,
      html: params.html,
      threadId: params.threadId,
      shipmentId: params.shipmentId,
      provider: params.provider,
      priority: params.priority || "normal",
      status: "pending",
      attempts: 0,
      maxAttempts: this.maxAttempts,
      createdAt: Date.now(),
      messageId,
      inReplyTo: params.inReplyTo,
      references: params.references,
    };

    return addToQueue(params.userId, queueItem);
  }

  /**
   * Process a single queue item
   */
  async processItem(
    userId: string,
    item: QueueItem
  ): Promise<SendEmailResult> {
    // Update status to sending
    await updateQueueItem(userId, item.id, { status: "sending" });

    try {
      // Get and decrypt credentials
      const encryptedCreds = await getCredentials(userId, item.provider);
      if (!encryptedCreds) {
        throw new Error(`No ${item.provider} credentials found`);
      }

      let credentials = tokenManager.decryptCredentials(encryptedCreds);

      // Refresh token if needed
      credentials = await tokenManager.refreshIfNeeded(
        item.provider,
        credentials
      );

      // Update credentials if refreshed
      if (credentials.expiresAt !== encryptedCreds.expiresAt) {
        await storeCredentials(
          userId,
          item.provider,
          tokenManager.encryptCredentials(credentials)
        );
      }

      // Send the email
      const provider =
        item.provider === "outlook" ? outlookProvider : gmailProvider;

      const result = await provider.send(credentials, {
        to: item.to,
        toName: item.toName,
        subject: item.subject,
        body: item.body,
        html: item.html,
        messageId: item.messageId,
        inReplyTo: item.inReplyTo,
        references: item.references,
      });

      if (result.success) {
        // Remove from queue on success
        await removeFromQueue(userId, item.id);
        return result;
      }

      throw new Error(result.error || "Failed to send email");
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";

      // Update attempt count
      const attempts = item.attempts + 1;

      if (attempts >= item.maxAttempts) {
        // Move to dead letter queue
        await moveToDeadLetterQueue(userId, {
          ...item,
          attempts,
          status: "failed",
          error: errorMessage,
        });

        return {
          success: false,
          error: `Max attempts reached: ${errorMessage}`,
        };
      }

      // Schedule retry
      const nextRetry = Date.now() + this.retryDelays[attempts - 1];
      await updateQueueItem(userId, item.id, {
        status: "retry",
        attempts,
        nextRetry,
        error: errorMessage,
      });

      return {
        success: false,
        error: `Attempt ${attempts}/${item.maxAttempts} failed: ${errorMessage}`,
      };
    }
  }

  /**
   * Process all ready items in the queue
   */
  async processQueue(userId: string, items: QueueItem[]): Promise<{
    processed: number;
    succeeded: number;
    failed: number;
  }> {
    const now = Date.now();
    const readyItems = items.filter(
      (item) =>
        item.status === "pending" ||
        (item.status === "retry" && item.nextRetry && item.nextRetry <= now)
    );

    // Sort by priority (high first) then by createdAt (oldest first)
    readyItems.sort((a, b) => {
      const priorityOrder = { high: 0, normal: 1, low: 2 };
      const priorityDiff =
        priorityOrder[a.priority] - priorityOrder[b.priority];
      if (priorityDiff !== 0) return priorityDiff;
      return a.createdAt - b.createdAt;
    });

    let succeeded = 0;
    let failed = 0;

    // Process items with rate limiting (max 10 per minute per provider)
    for (const item of readyItems.slice(0, 10)) {
      const result = await this.processItem(userId, item);
      if (result.success) {
        succeeded++;
      } else {
        failed++;
      }

      // Small delay between sends to avoid rate limits
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    return {
      processed: readyItems.length,
      succeeded,
      failed,
    };
  }

  /**
   * Get queue statistics
   */
  getQueueStats(items: QueueItem[]): {
    pending: number;
    sending: number;
    retry: number;
    failed: number;
    total: number;
  } {
    return {
      pending: items.filter((i) => i.status === "pending").length,
      sending: items.filter((i) => i.status === "sending").length,
      retry: items.filter((i) => i.status === "retry").length,
      failed: items.filter((i) => i.status === "failed").length,
      total: items.length,
    };
  }
}

export const queueManager = new QueueManager();
