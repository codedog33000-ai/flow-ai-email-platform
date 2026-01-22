import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/auth-options";
import { createEmailEngine } from "@/lib/email/engine";
import type { EmailProvider } from "@/lib/email/types";

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = (session.user as { id: string }).id;
    const body = await request.json();

    const {
      provider,
      to,
      toName,
      subject,
      message,
      html,
      threadId,
      shipmentId,
      immediate = false,
    } = body;

    if (!provider || !to || !subject || !message) {
      return NextResponse.json(
        { error: "Missing required fields: provider, to, subject, message" },
        { status: 400 }
      );
    }

    const emailEngine = createEmailEngine(userId);

    if (immediate) {
      // Send immediately
      const result = await emailEngine.sendImmediate(provider as EmailProvider, {
        to,
        toName,
        subject,
        body: message,
        html,
      });

      return NextResponse.json(result);
    } else {
      // Add to queue
      const queueId = await emailEngine.queueEmail(provider as EmailProvider, {
        to,
        toName,
        subject,
        body: message,
        html,
        threadId,
        shipmentId,
      });

      return NextResponse.json({ success: true, queueId });
    }
  } catch (error) {
    console.error("Email send error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
