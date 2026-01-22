import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/auth-options";
import { createEmailEngine } from "@/lib/email/engine";
import { getShipment, updateShipment, getCredentials } from "@/lib/firebase/client";
import type { EmailProvider } from "@/lib/email/types";

export async function POST(
  request: NextRequest,
  { params }: { params: { shipmentId: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = (session.user as { id: string }).id;
    const { shipmentId } = params;

    // Get shipment
    const shipment = await getShipment(userId, shipmentId);
    if (!shipment) {
      return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
    }

    // Determine which provider to use
    let provider: EmailProvider = "gmail";

    // Check which provider is connected
    const gmailCreds = await getCredentials(userId, "gmail");
    const outlookCreds = await getCredentials(userId, "outlook");

    if (outlookCreds && !gmailCreds) {
      provider = "outlook";
    } else if (!gmailCreds && !outlookCreds) {
      return NextResponse.json(
        { error: "No email provider connected" },
        { status: 400 }
      );
    }

    // Send ETA request
    const emailEngine = createEmailEngine(userId);
    const result = await emailEngine.sendEtaRequest(shipment, provider);

    if (result.success) {
      // Update shipment with last ETA request time and thread ID
      await updateShipment(userId, shipmentId, {
        lastEtaRequest: Date.now(),
        threadId: result.threadId,
      });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("ETA request error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
