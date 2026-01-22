import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/auth-options";
import { storeCredentials } from "@/lib/firebase/client";
import { tokenManager } from "@/lib/email/services/token-manager";

const TOKEN_URL = "https://login.microsoftonline.com/common/oauth2/v2.0/token";
const GRAPH_ME_URL = "https://graph.microsoft.com/v1.0/me";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const searchParams = request.nextUrl.searchParams;
    const code = searchParams.get("code");
    const error = searchParams.get("error");

    if (error) {
      console.error("Outlook OAuth error:", error);
      return NextResponse.redirect(
        new URL("/settings/email-accounts?error=oauth_denied", request.url)
      );
    }

    if (!code) {
      return NextResponse.redirect(
        new URL("/settings/email-accounts?error=no_code", request.url)
      );
    }

    // Exchange code for tokens
    const tokenResponse = await fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: process.env.OUTLOOK_CLIENT_ID!,
        client_secret: process.env.OUTLOOK_CLIENT_SECRET!,
        code,
        grant_type: "authorization_code",
        redirect_uri: `${process.env.NEXTAUTH_URL}/api/auth/callback/outlook`,
        scope:
          "https://graph.microsoft.com/Mail.ReadWrite https://graph.microsoft.com/Mail.Send https://graph.microsoft.com/User.Read offline_access",
      }),
    });

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.json();
      console.error("Outlook token exchange failed:", errorData);
      return NextResponse.redirect(
        new URL("/settings/email-accounts?error=token_exchange", request.url)
      );
    }

    const tokenData = await tokenResponse.json();

    // Get user email
    const userResponse = await fetch(GRAPH_ME_URL, {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    });

    if (!userResponse.ok) {
      return NextResponse.redirect(
        new URL("/settings/email-accounts?error=userinfo", request.url)
      );
    }

    const userData = await userResponse.json();
    const userEmail = userData.mail || userData.userPrincipalName;

    // Encrypt and store credentials
    const userId = (session.user as { id: string }).id;
    const encryptedCredentials = tokenManager.encryptCredentials({
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresAt: Date.now() + tokenData.expires_in * 1000,
      email: userEmail,
    });

    await storeCredentials(userId, "outlook", encryptedCredentials);

    return NextResponse.redirect(
      new URL("/settings/email-accounts?success=outlook", request.url)
    );
  } catch (error) {
    console.error("Outlook callback error:", error);
    return NextResponse.redirect(
      new URL("/settings/email-accounts?error=unknown", request.url)
    );
  }
}
