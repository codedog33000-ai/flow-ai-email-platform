import crypto from "crypto";
import type { EmailCredentials, EmailProvider } from "../types";
import { outlookProvider } from "../providers/outlook";
import { gmailProvider } from "../providers/gmail";

// AES-256-GCM encryption for tokens
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

export class TokenManager {
  private encryptionKey: Buffer;

  constructor() {
    const key = process.env.TOKEN_ENCRYPTION_KEY;
    if (!key || key.length < 32) {
      // Use a default key for development (NOT for production)
      this.encryptionKey = crypto
        .createHash("sha256")
        .update(key || "development-key-change-in-production")
        .digest();
    } else {
      this.encryptionKey = Buffer.from(key, "hex");
    }
  }

  encrypt(data: string): string {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, this.encryptionKey, iv);

    let encrypted = cipher.update(data, "utf8", "hex");
    encrypted += cipher.final("hex");

    const authTag = cipher.getAuthTag();

    // Format: iv:authTag:encrypted
    return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
  }

  decrypt(data: string): string {
    const parts = data.split(":");
    if (parts.length !== 3) {
      throw new Error("Invalid encrypted data format");
    }

    const [ivHex, authTagHex, encrypted] = parts;
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");

    const decipher = crypto.createDecipheriv(ALGORITHM, this.encryptionKey, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
  }

  encryptCredentials(credentials: EmailCredentials): {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
    email: string;
  } {
    return {
      accessToken: this.encrypt(credentials.accessToken),
      refreshToken: this.encrypt(credentials.refreshToken),
      expiresAt: credentials.expiresAt,
      email: credentials.email,
    };
  }

  decryptCredentials(encryptedCredentials: {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
    email: string;
  }): EmailCredentials {
    return {
      accessToken: this.decrypt(encryptedCredentials.accessToken),
      refreshToken: this.decrypt(encryptedCredentials.refreshToken),
      expiresAt: encryptedCredentials.expiresAt,
      email: encryptedCredentials.email,
    };
  }

  async refreshIfNeeded(
    provider: EmailProvider,
    credentials: EmailCredentials
  ): Promise<EmailCredentials> {
    const BUFFER_MS = 10 * 60 * 1000; // 10 minutes before expiry

    if (credentials.expiresAt - Date.now() > BUFFER_MS) {
      return credentials;
    }

    console.log(`Refreshing ${provider} token (expires in ${Math.round((credentials.expiresAt - Date.now()) / 1000)}s)`);

    const providerInstance =
      provider === "outlook" ? outlookProvider : gmailProvider;

    const newCredentials = await providerInstance.refreshToken(
      credentials.refreshToken
    );

    // Get user email if not present
    if (!newCredentials.email) {
      newCredentials.email = await providerInstance.getUserEmail(newCredentials);
    }

    return newCredentials;
  }

  isExpired(credentials: EmailCredentials): boolean {
    return Date.now() >= credentials.expiresAt;
  }

  isExpiringSoon(credentials: EmailCredentials, bufferMs = 10 * 60 * 1000): boolean {
    return Date.now() >= credentials.expiresAt - bufferMs;
  }
}

export const tokenManager = new TokenManager();
