"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Header } from "@/components/layout/Header";
import { getCredentials } from "@/lib/firebase/client";
import Link from "next/link";

interface ProviderStatus {
  connected: boolean;
  email?: string;
  loading: boolean;
}

export default function EmailAccountsPage() {
  const { data: session } = useSession();
  const [outlook, setOutlook] = useState<ProviderStatus>({ connected: false, loading: true });
  const [gmail, setGmail] = useState<ProviderStatus>({ connected: false, loading: true });

  useEffect(() => {
    const checkConnections = async () => {
      if (!session?.user) return;

      const userId = (session.user as { id: string }).id;

      // Check Outlook
      const outlookCreds = await getCredentials(userId, "outlook");
      setOutlook({
        connected: !!outlookCreds,
        email: outlookCreds?.email,
        loading: false,
      });

      // Check Gmail
      const gmailCreds = await getCredentials(userId, "gmail");
      setGmail({
        connected: !!gmailCreds,
        email: gmailCreds?.email,
        loading: false,
      });
    };

    checkConnections();
  }, [session]);

  const handleConnectOutlook = () => {
    // Redirect to Outlook OAuth
    const clientId = process.env.NEXT_PUBLIC_OUTLOOK_CLIENT_ID;
    const redirectUri = `${window.location.origin}/api/auth/callback/outlook`;
    const scope = encodeURIComponent(
      "https://graph.microsoft.com/Mail.ReadWrite https://graph.microsoft.com/Mail.Send https://graph.microsoft.com/User.Read offline_access"
    );

    window.location.href = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=${scope}&response_mode=query`;
  };

  const handleConnectGmail = () => {
    // Redirect to Gmail OAuth
    const clientId = process.env.NEXT_PUBLIC_GMAIL_CLIENT_ID;
    const redirectUri = `${window.location.origin}/api/auth/callback/gmail`;
    const scope = encodeURIComponent(
      "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/userinfo.email"
    );

    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=${scope}&access_type=offline&prompt=consent`;
  };

  return (
    <div className="flex flex-col h-full">
      <Header title="Email Accounts" />

      <div className="flex-1 p-6 overflow-auto">
        <div className="max-w-2xl">
          <Link
            href="/settings"
            className="inline-flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-blue-600 transition mb-6"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to settings
          </Link>

          <p className="text-gray-600 dark:text-gray-400 mb-6">
            Connect your email accounts to send automated ETA follow-up emails and receive replies.
          </p>

          <div className="space-y-4">
            {/* Outlook */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900 rounded-lg flex items-center justify-center">
                    <svg className="w-7 h-7 text-blue-600" viewBox="0 0 24 24">
                      <path
                        fill="currentColor"
                        d="M21.17 2.06A2.82 2.82 0 0018.42 1H5.58a2.82 2.82 0 00-2.75 1.06A2.75 2.75 0 002 4.41v15.18a2.82 2.82 0 002.83 2.82h12.84a2.82 2.82 0 002.83-2.82V4.41a2.75 2.75 0 00-.33-1.35zM6.25 16.5l3-8h1.5l3 8h-1.5l-.75-2h-3l-.75 2zm2-3h2l-1-3z"
                      />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                      Microsoft Outlook
                    </h3>
                    {outlook.loading ? (
                      <p className="text-sm text-gray-500">Checking...</p>
                    ) : outlook.connected ? (
                      <p className="text-sm text-green-600 dark:text-green-400">
                        Connected: {outlook.email}
                      </p>
                    ) : (
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        Not connected
                      </p>
                    )}
                  </div>
                </div>
                <button
                  onClick={handleConnectOutlook}
                  disabled={outlook.loading}
                  className={`px-4 py-2 rounded-lg font-medium transition ${
                    outlook.connected
                      ? "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                      : "bg-blue-600 text-white hover:bg-blue-700"
                  }`}
                >
                  {outlook.connected ? "Reconnect" : "Connect"}
                </button>
              </div>
            </div>

            {/* Gmail */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-red-100 dark:bg-red-900 rounded-lg flex items-center justify-center">
                    <svg className="w-7 h-7 text-red-600" viewBox="0 0 24 24">
                      <path
                        fill="currentColor"
                        d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"
                      />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                      Google Gmail
                    </h3>
                    {gmail.loading ? (
                      <p className="text-sm text-gray-500">Checking...</p>
                    ) : gmail.connected ? (
                      <p className="text-sm text-green-600 dark:text-green-400">
                        Connected: {gmail.email}
                      </p>
                    ) : (
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        Not connected
                      </p>
                    )}
                  </div>
                </div>
                <button
                  onClick={handleConnectGmail}
                  disabled={gmail.loading}
                  className={`px-4 py-2 rounded-lg font-medium transition ${
                    gmail.connected
                      ? "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                      : "bg-red-600 text-white hover:bg-red-700"
                  }`}
                >
                  {gmail.connected ? "Reconnect" : "Connect"}
                </button>
              </div>
            </div>
          </div>

          {/* Info */}
          <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
            <h4 className="font-medium text-blue-900 dark:text-blue-300 mb-2">
              Why connect your email?
            </h4>
            <ul className="text-sm text-blue-800 dark:text-blue-400 space-y-1">
              <li>- Send automated ETA follow-up emails to carriers</li>
              <li>- Receive and track carrier replies in real-time</li>
              <li>- All emails sent from your own address</li>
              <li>- Secure OAuth connection (we never see your password)</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
