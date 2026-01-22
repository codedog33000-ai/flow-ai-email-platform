import type { Thread, Message } from "@/types";
import type { EmailMessage } from "../types";

/**
 * ThreadManager handles email conversation threading using RFC 5322 headers.
 * It groups emails by Message-ID, In-Reply-To, and References headers.
 */
export class ThreadManager {
  /**
   * Generate a unique Message-ID for a new email
   */
  generateMessageId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 11);
    return `<${timestamp}.${random}@flowai.app>`;
  }

  /**
   * Find which thread an incoming email belongs to based on headers
   */
  findThreadForMessage(
    message: EmailMessage,
    threads: Thread[],
    messages: Message[]
  ): Thread | null {
    // Check In-Reply-To header first
    if (message.inReplyTo) {
      const parentMessage = messages.find(
        (m) => m.messageId === message.inReplyTo
      );
      if (parentMessage) {
        return threads.find((t) => t.id === parentMessage.threadId) || null;
      }
    }

    // Check References header
    if (message.references) {
      const refIds = message.references.split(/\s+/);
      for (const refId of refIds) {
        const refMessage = messages.find((m) => m.messageId === refId);
        if (refMessage) {
          return threads.find((t) => t.id === refMessage.threadId) || null;
        }
      }
    }

    // Check by subject line (remove Re:, Fwd: prefixes)
    const normalizedSubject = this.normalizeSubject(message.subject);
    const matchingThread = threads.find((t) => {
      const threadSubject = this.normalizeSubject(t.subject);
      return threadSubject === normalizedSubject;
    });

    if (matchingThread) {
      // Verify sender matches the carrier in the thread
      const senderEmail = this.extractEmail(message.from);
      if (
        senderEmail.toLowerCase() ===
        matchingThread.carrier.email.toLowerCase()
      ) {
        return matchingThread;
      }
    }

    return null;
  }

  /**
   * Build the References header for a reply email
   */
  buildReferences(thread: Thread, messages: Message[]): string {
    // Get all message IDs in the thread, oldest first
    const threadMessages = messages
      .filter((m) => m.threadId === thread.id)
      .sort((a, b) => a.timestamp - b.timestamp);

    const refs = threadMessages.map((m) => m.messageId);

    // Limit to last 10 references (common practice)
    return refs.slice(-10).join(" ");
  }

  /**
   * Get the Message-ID to reply to (most recent in thread)
   */
  getInReplyTo(thread: Thread, messages: Message[]): string | undefined {
    const threadMessages = messages
      .filter((m) => m.threadId === thread.id)
      .sort((a, b) => b.timestamp - a.timestamp);

    return threadMessages[0]?.messageId;
  }

  /**
   * Normalize subject line by removing Re:, Fwd: prefixes
   */
  private normalizeSubject(subject: string): string {
    return subject
      .replace(/^(re:|fwd:|fw:)\s*/gi, "")
      .replace(/^(re:|fwd:|fw:)\s*/gi, "") // Remove multiple prefixes
      .trim()
      .toLowerCase();
  }

  /**
   * Extract email address from a "Name <email>" format string
   */
  private extractEmail(from: string): string {
    const match = from.match(/<([^>]+)>/);
    return match ? match[1] : from;
  }

  /**
   * Check if a message is a reply (has Re: or similar prefix)
   */
  isReply(subject: string): boolean {
    return /^(re:|fwd:|fw:)\s*/i.test(subject);
  }

  /**
   * Get reply subject (add Re: if not present)
   */
  getReplySubject(originalSubject: string): string {
    if (this.isReply(originalSubject)) {
      return originalSubject;
    }
    return `Re: ${originalSubject}`;
  }

  /**
   * Determine thread status based on messages
   */
  determineThreadStatus(
    messages: Message[],
    userEmail: string
  ): "active" | "waiting_reply" | "completed" {
    if (messages.length === 0) return "active";

    const latestMessage = messages.sort((a, b) => b.timestamp - a.timestamp)[0];

    if (latestMessage.direction === "outbound") {
      return "waiting_reply";
    }

    return "active";
  }
}

export const threadManager = new ThreadManager();
