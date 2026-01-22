"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useParams, useRouter } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { subscribeToMessages, updateThread } from "@/lib/firebase/client";
import type { Message, Thread } from "@/types";
import { ref, get } from "firebase/database";
import { getFirebaseDatabase } from "@/lib/firebase/config";
import Link from "next/link";

export default function ThreadDetailPage() {
  const { data: session } = useSession();
  const params = useParams();
  const router = useRouter();
  const threadId = params.threadId as string;

  const [thread, setThread] = useState<Thread | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session?.user || !threadId) return;

    const userId = (session.user as { id: string }).id;

    // Load thread data
    const loadThread = async () => {
      const db = getFirebaseDatabase();
      const threadRef = ref(db, `users/${userId}/threads/${threadId}`);
      const snapshot = await get(threadRef);
      if (snapshot.exists()) {
        setThread({ ...snapshot.val(), id: threadId });
      }
    };

    loadThread();

    // Subscribe to messages
    const unsub = subscribeToMessages(userId, threadId, (data) => {
      setMessages(data);
      setLoading(false);
    });

    return () => unsub();
  }, [session, threadId]);

  const handleMarkComplete = async () => {
    if (!session?.user || !thread) return;
    const userId = (session.user as { id: string }).id;
    await updateThread(userId, threadId, { status: "completed" });
    setThread({ ...thread, status: "completed" });
  };

  const formatDateTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleString();
  };

  if (loading) {
    return (
      <div className="flex flex-col h-full">
        <Header title="Conversation" />
        <div className="flex-1 p-6 flex items-center justify-center">
          <div className="text-gray-500">Loading...</div>
        </div>
      </div>
    );
  }

  if (!thread) {
    return (
      <div className="flex flex-col h-full">
        <Header title="Conversation" />
        <div className="flex-1 p-6 flex items-center justify-center">
          <div className="text-center">
            <p className="text-gray-500 mb-4">Conversation not found</p>
            <Link href="/conversations" className="text-blue-600 hover:text-blue-700">
              Back to conversations
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <Header title="Conversation" />

      <div className="flex-1 p-6 overflow-auto">
        {/* Back button and header */}
        <div className="mb-6">
          <Link
            href="/conversations"
            className="inline-flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-blue-600 transition mb-4"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to conversations
          </Link>

          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  {thread.carrier.company || thread.carrier.email}
                </h2>
                <p className="text-gray-600 dark:text-gray-400">{thread.carrier.email}</p>
                <p className="text-sm text-gray-500 dark:text-gray-500 mt-1">
                  {thread.subject}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1 text-sm rounded-full ${
                    thread.status === "waiting_reply"
                      ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300"
                      : thread.status === "active"
                        ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300"
                        : "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300"
                  }`}
                >
                  {thread.status === "waiting_reply"
                    ? "Awaiting Reply"
                    : thread.status === "active"
                      ? "Active"
                      : "Completed"}
                </span>
                {thread.status !== "completed" && (
                  <button
                    onClick={handleMarkComplete}
                    className="px-3 py-1 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
                  >
                    Mark Complete
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="space-y-4">
          {messages.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-8 text-center text-gray-500">
              No messages yet
            </div>
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.direction === "outbound" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-2xl rounded-xl p-4 ${
                    message.direction === "outbound"
                      ? "bg-blue-600 text-white"
                      : "bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className="font-semibold text-sm">
                      {message.direction === "outbound" ? "You" : thread.carrier.company || "Carrier"}
                    </span>
                    <span
                      className={`text-xs ${
                        message.direction === "outbound"
                          ? "text-blue-200"
                          : "text-gray-500 dark:text-gray-400"
                      }`}
                    >
                      {formatDateTime(message.timestamp)}
                    </span>
                    {message.automationGenerated && (
                      <span
                        className={`text-xs px-2 py-0.5 rounded ${
                          message.direction === "outbound"
                            ? "bg-blue-500 text-blue-100"
                            : "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300"
                        }`}
                      >
                        Auto
                      </span>
                    )}
                  </div>
                  <div className="whitespace-pre-wrap text-sm">{message.body}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
