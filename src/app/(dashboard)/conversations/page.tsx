"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Header } from "@/components/layout/Header";
import { subscribeToThreads } from "@/lib/firebase/client";
import type { Thread } from "@/types";
import Link from "next/link";

export default function ConversationsPage() {
  const { data: session } = useSession();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "active" | "waiting" | "completed">("all");

  useEffect(() => {
    if (!session?.user) return;

    const userId = (session.user as { id: string }).id;
    const unsub = subscribeToThreads(userId, (data) => {
      setThreads(data);
      setLoading(false);
    });

    return () => unsub();
  }, [session]);

  const filteredThreads = threads.filter((t) => {
    if (filter === "all") return true;
    if (filter === "active") return t.status === "active";
    if (filter === "waiting") return t.status === "waiting_reply";
    if (filter === "completed") return t.status === "completed";
    return true;
  });

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();

    if (diff < 60000) return "Just now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;

    return date.toLocaleDateString();
  };

  return (
    <div className="flex flex-col h-full">
      <Header title="Conversations" />

      <div className="flex-1 p-6 overflow-auto">
        {/* Filters */}
        <div className="flex gap-2 mb-6">
          {(["all", "active", "waiting", "completed"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                filter === f
                  ? "bg-blue-600 text-white"
                  : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
              }`}
            >
              {f === "all"
                ? "All"
                : f === "active"
                  ? "Active"
                  : f === "waiting"
                    ? "Awaiting Reply"
                    : "Completed"}
            </button>
          ))}
        </div>

        {/* Thread List */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm">
          {loading ? (
            <div className="p-8 text-center text-gray-500">
              Loading conversations...
            </div>
          ) : filteredThreads.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              <svg
                className="w-16 h-16 mx-auto mb-4 text-gray-300"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                />
              </svg>
              <p className="text-lg font-medium">No conversations yet</p>
              <p className="text-sm mt-2">
                Conversations will appear here when you start tracking shipments
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {filteredThreads.map((thread) => (
                <Link
                  key={thread.id}
                  href={`/conversations/${thread.id}`}
                  className="flex items-center gap-4 p-4 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                >
                  {/* Avatar */}
                  <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center flex-shrink-0">
                    <span className="text-blue-600 dark:text-blue-400 font-semibold text-lg">
                      {thread.carrier.company?.[0]?.toUpperCase() ||
                        thread.carrier.email[0]?.toUpperCase() ||
                        "C"}
                    </span>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-gray-900 dark:text-white truncate">
                        {thread.carrier.company || thread.carrier.email}
                      </p>
                      <span className="text-sm text-gray-500 dark:text-gray-400 flex-shrink-0 ml-2">
                        {formatDate(thread.lastMessageAt)}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-300 truncate">
                      {thread.subject}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className={`px-2 py-0.5 text-xs rounded-full ${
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
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {thread.messageCount} message
                        {thread.messageCount !== 1 ? "s" : ""}
                      </span>
                      {thread.automationInitiated && (
                        <span className="text-xs text-purple-600 dark:text-purple-400">
                          Auto
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Arrow */}
                  <svg
                    className="w-5 h-5 text-gray-400 flex-shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
