import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/auth-options";
import { createEmailEngine } from "@/lib/email/engine";
import { subscribeToThreads, subscribeToMessages } from "@/lib/firebase/client";
import type { Thread, Message } from "@/types";

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = (session.user as { id: string }).id;
    const body = await request.json();
    const { provider, since } = body;

    if (!provider) {
      return NextResponse.json(
        { error: "Missing required field: provider" },
        { status: 400 }
      );
    }

    const emailEngine = createEmailEngine(userId);

    // Poll for new messages
    const pollResult = await emailEngine.pollInbox(provider, since);

    if (pollResult.messages.length === 0) {
      return NextResponse.json({
        success: true,
        newMessages: 0,
        threadsUpdated: 0,
      });
    }

    // Get existing threads and messages for matching
    // Note: In a real implementation, you'd want to use the Firebase Admin SDK
    // to fetch this data server-side instead of using the client SDK
    // For now, we'll return the raw messages and let the client handle matching

    return NextResponse.json({
      success: true,
      messages: pollResult.messages,
      count: pollResult.messages.length,
    });
  } catch (error) {
    console.error("Email poll error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
