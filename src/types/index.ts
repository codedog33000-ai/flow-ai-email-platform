// User types
export interface User {
  id: string;
  email: string;
  displayName: string;
  company?: string;
  createdAt: number;
  lastLogin: number;
}

export interface UserSettings {
  defaultProvider: "outlook" | "gmail";
  automationEnabled: boolean;
  etaFollowUpEnabled: boolean;
  etaIntervalHours: number;
  workingHoursStart: string;
  workingHoursEnd: string;
  timezone: string;
}

// Email provider credentials
export interface EmailCredentials {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  email: string;
  lastRefresh: number;
}

// Conversation thread
export interface Thread {
  id: string;
  shipmentId?: string;
  carrier: {
    email: string;
    company: string;
    contact: string;
  };
  subject: string;
  messageIds: string[];
  externalIds: string[];
  lastMessageAt: number;
  lastMessageFrom: string;
  status: "active" | "waiting_reply" | "completed";
  provider: "outlook" | "gmail";
  messageCount: number;
  startedAt: number;
  automationInitiated: boolean;
}

// Email message
export interface Message {
  id: string;
  threadId: string;
  messageId: string; // RFC 5322 Message-ID
  outlookId?: string;
  gmailId?: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  htmlBody?: string;
  direction: "inbound" | "outbound";
  timestamp: number;
  status: "sent" | "delivered" | "read" | "failed";
  automationGenerated: boolean;
}

// Email queue item
export interface QueueItem {
  id: string;
  to: string;
  toName?: string;
  subject: string;
  body: string;
  html?: string;
  threadId?: string;
  shipmentId?: string;
  provider: "outlook" | "gmail";
  priority: "high" | "normal" | "low";
  status: "pending" | "sending" | "sent" | "failed" | "retry";
  attempts: number;
  maxAttempts: number;
  nextRetry?: number;
  createdAt: number;
  sentAt?: number;
  error?: string;
  messageId: string;
  inReplyTo?: string;
  references?: string;
}

// Shipment
export interface Shipment {
  id: string;
  loadNumber: string;
  carrier: {
    email: string;
    company: string;
    phone?: string;
    contact: string;
  };
  pickup: {
    location: string;
    city: string;
    state: string;
    scheduledAt: number;
    actualAt?: number;
    coordinates?: { lat: number; lng: number };
  };
  delivery: {
    location: string;
    city: string;
    state: string;
    scheduledAt: number;
    actualAt?: number;
    coordinates?: { lat: number; lng: number };
  };
  status: "booked" | "dispatched" | "en_route" | "delivered" | "completed";
  currentLocation?: {
    lat: number;
    lng: number;
    updatedAt: number;
  };
  etaHistory: Array<{ eta: string; source: string; timestamp: number }>;
  lastEtaRequest?: number;
  threadId?: string;
  createdAt: number;
  updatedAt: number;
}

// Automation template
export interface EmailTemplate {
  id: string;
  name: string;
  type: "eta_request" | "follow_up" | "custom";
  subject: string;
  body: string;
}

// Automation rule
export interface AutomationRule {
  id: string;
  name: string;
  trigger: "time_elapsed" | "no_reply" | "status_change";
  conditions: Record<string, unknown>;
  action: "send_template" | "flag_review";
  templateId?: string;
  enabled: boolean;
}

// API response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}
